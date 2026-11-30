# CloudGuard EC2 배포 체크리스트 (Amazon Linux 2023)

대상은 Amazon Linux 2023 EC2 한 대입니다. 브라우저 트래픽은 Nginx의 80번 포트로 받고, FastAPI는 `127.0.0.1:8000`에서만 실행합니다. 보안 그룹에는 TCP 80을 허용하고, SSH 22는 관리자의 IP로 제한하세요. 8000번 포트는 외부에 열지 않습니다.

## 1. 자체 VPC와 EC2 준비

AWS 콘솔에서 다음 순서로 구성합니다. 과제에서 배정한 CIDR이 있으면 그 값을 사용하고, `80.80.0.0/16` 또는 `70.70.0.0/16`을 쓰라고 안내받았다면 실제 VPC에 적용하기 전에 교수님 지침을 확인하세요. 두 대역은 RFC1918 사설 대역이 아닙니다.

1. **VPC → VPC 생성**에서 새 VPC를 만듭니다.
2. 같은 VPC에 퍼블릭 서브넷을 만들고 EC2를 배치할 가용 영역을 선택합니다.
3. 인터넷 게이트웨이를 생성해 VPC에 연결합니다.
4. 라우팅 테이블에 `0.0.0.0/0` 경로를 인터넷 게이트웨이로 추가하고 퍼블릭 서브넷에 연결합니다.
5. 서브넷의 퍼블릭 IPv4 자동 할당을 켜거나 EC2 시작 과정에서 퍼블릭 IPv4를 할당합니다.
6. Amazon Linux 2023 AMI(64-bit x86) 인스턴스를 새 VPC와 퍼블릭 서브넷에 생성합니다. `t3.micro`를 선택한다면 x86 아키텍처 AMI를 사용하세요.
7. 인스턴스 보안 그룹 인바운드에는 HTTP TCP 80을 `0.0.0.0/0`에서 허용하고, SSH TCP 22는 본인 IP `/32`만 허용합니다. TCP 8000 인바운드 규칙은 만들지 않습니다.

## 2. EC2 IAM 역할 연결

장기 액세스 키 대신 EC2 인스턴스 프로파일을 사용합니다. **IAM → 정책 생성**에서 아래 읽기 전용 정책을 만들고, **IAM → 역할 생성 → AWS 서비스 → EC2** 역할에 연결합니다.

```json
{
	"Version": "2012-10-17",
	"Statement": [{
		"Effect": "Allow",
		"Action": [
			"ec2:DescribeInstances",
			"ec2:DescribeAddresses",
			"rds:DescribeDBInstances"
		],
		"Resource": "*"
	}]
}
```

EC2 콘솔에서 인스턴스를 선택하고 **작업 → 보안 → IAM 역할 수정**으로 생성한 역할을 연결합니다. 이후 CloudGuard 계정 연동 창의 AWS 탭에서 **EC2 IAM 역할**을 선택하고 리전만 입력하면 됩니다. 이 모드는 EC2에 배포된 백엔드에서만 사용할 수 있습니다. 로컬 PC에서 직접 스캔할 때는 액세스 키 방식을 사용하세요.

## Azure 라이브 스캔 선택 설정

1. Azure Portal의 **Microsoft Entra ID → 앱 등록**에서 CloudGuard용 앱을 등록합니다.
2. 앱의 **인증서 및 비밀 → 새 클라이언트 암호**에서 암호를 만들고, 생성 직후 표시되는 값을 안전하게 보관합니다.
3. 대상 구독의 **액세스 제어(IAM)**에서 앱의 서비스 주체에 **Reader** 역할을 부여합니다. VM과 Public IP를 조회하는 데 필요한 읽기 전용 권한입니다.
4. 앱 등록의 **개요**에서 Tenant ID와 Client ID를, Azure 구독 화면에서 Subscription ID를 확인합니다.
5. CloudGuard 계정 연동의 Azure 탭에 Tenant ID, Client ID, Client Secret, Subscription ID를 입력합니다.

Azure 스캐너는 구독 내 VM의 전원 상태와 미연결 Public IP를 조회합니다. Azure VM 단가는 일부 크기만 포함한 참고 추정치이며 지역과 OS/라이선스에 따라 실제 청구액과 다를 수 있습니다.

## 3. 로컬에서 프런트엔드 빌드 및 업로드

로컬 프로젝트 루트에서 PowerShell을 열고 EC2 퍼블릭 IP와 SSH 키 경로를 지정합니다. 로컬에는 Node.js 20 이상이 필요합니다.

```powershell
$KEY = "C:\path\to\your-key.pem"
$EC2 = "ec2-user@EC2_PUBLIC_IP"

npm ci --prefix frontend
npm run build --prefix frontend

ssh -i $KEY $EC2 "mkdir -p /home/ec2-user/cloudguard"
scp -i $KEY -r .\backend .\deploy ${EC2}:/home/ec2-user/cloudguard/
scp -i $KEY -r .\frontend\dist ${EC2}:/home/ec2-user/cloudguard/
```

업로드 후 원격 경로는 `/home/ec2-user/cloudguard/backend`, `/home/ec2-user/cloudguard/deploy`, `/home/ec2-user/cloudguard/dist`가 됩니다.

## 4. Amazon Linux 패키지 및 Python 가상환경

EC2에 접속합니다.

```bash
ssh -i /path/to/your-key.pem ec2-user@EC2_PUBLIC_IP
```

필수 패키지를 설치하고 백엔드 가상환경을 구성합니다.

```bash
sudo dnf upgrade -y
sudo dnf install -y nginx python3 python3-pip

cd /home/ec2-user/cloudguard/backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
deactivate
```

## 5. React 정적 파일 배치

```bash
sudo mkdir -p /var/www/cloudguard/dist
sudo cp -a /home/ec2-user/cloudguard/dist/. /var/www/cloudguard/dist/
sudo chown -R nginx:nginx /var/www/cloudguard
sudo find /var/www/cloudguard -type d -exec chmod 755 {} \;
sudo find /var/www/cloudguard -type f -exec chmod 644 {} \;
```

## 6. Nginx 적용

```bash
sudo cp /home/ec2-user/cloudguard/deploy/nginx.conf /etc/nginx/conf.d/cloudguard.conf
sudo rm -f /etc/nginx/conf.d/default.conf
sudo nginx -t
sudo systemctl enable --now nginx
sudo systemctl reload nginx
```

Nginx 설정은 `/`에서 `/var/www/cloudguard/dist`의 React 파일을 제공하고, `/api/` 요청만 로컬 FastAPI로 전달합니다. React SPA 새로고침을 위해 `try_files` fallback을 포함합니다.

## 7. FastAPI systemd 서비스 적용

현재 백엔드 모듈은 패키지 상대 import를 사용하므로 작업 디렉터리를 프로젝트 루트로 두고 `backend.main:app`으로 시작해야 합니다. 이는 `/home/ec2-user/cloudguard/backend` 안에서 `main:app`을 불러오는 방식과 달리 import 오류 없이 현재 코드 구조와 맞습니다.

```bash
sudo cp /home/ec2-user/cloudguard/deploy/cloudguard.service /etc/systemd/system/cloudguard.service
sudo systemctl daemon-reload
sudo systemctl enable --now cloudguard
sudo systemctl status cloudguard --no-pager
```

문제가 있으면 다음 명령으로 로그를 확인합니다.

```bash
sudo journalctl -u cloudguard -n 100 --no-pager
sudo journalctl -u cloudguard -f
```

## 8. 배포 확인

```bash
curl http://127.0.0.1:8000/api/health
curl http://127.0.0.1/api/health
```

브라우저에서 다음 경로를 확인합니다.

- `http://EC2_PUBLIC_IP/` React 대시보드
- `http://EC2_PUBLIC_IP/api/health` API 상태 확인
- `http://EC2_PUBLIC_IP/api/docs` FastAPI 문서

## 재배포

로컬에서 `npm run build --prefix frontend`를 다시 실행한 뒤 `dist` 폴더를 업로드하고 정적 파일을 교체합니다.

```powershell
scp -i $KEY -r .\frontend\dist ${EC2}:/home/ec2-user/cloudguard/
```

EC2에서:

```bash
sudo rm -rf /var/www/cloudguard/dist
sudo mkdir -p /var/www/cloudguard/dist
sudo cp -a /home/ec2-user/cloudguard/dist/. /var/www/cloudguard/dist/
sudo chown -R nginx:nginx /var/www/cloudguard
```

백엔드 코드를 변경한 경우 파일을 다시 업로드하고 서비스를 재시작합니다.

```bash
sudo systemctl restart cloudguard
sudo systemctl status cloudguard --no-pager
```

> 현재 구성은 HTTP입니다. 도메인을 연결한 뒤 HTTPS 인증서와 Nginx TLS 설정을 별도로 추가하세요.