# CloudGuard

CloudGuard는 AWS, Google Cloud Platform(GCP), Microsoft Azure의 리소스와 예상 비용을 하나의 화면에서 확인하고 과금 누수 후보를 찾아내는 멀티 클라우드 비용 모니터링 웹 애플리케이션입니다.

## 주요 기능

- 데모 리소스 조회
- AWS 리소스 실시간 조회
- GCP 리소스 실시간 조회
- Azure 리소스 실시간 조회
- 클라우드 제공사별 필터링
- 과금 누수 후보 필터링
- 월 예상 비용 및 절감 가능액 계산
- 정리 CLI 명령어 복사
- AWS EC2 IAM 역할 또는 액세스 키 인증
- GCP 서비스 계정 JSON 인증
- Azure 서비스 주체 인증

## 기술 구성

- Frontend: React 18, Vite, Axios, Recharts, Lucide React
- Backend: Python, FastAPI, Pydantic
- Cloud SDK: boto3, google-cloud-compute, google-auth, azure-identity, azure-mgmt-compute, azure-mgmt-network
- Deployment: Amazon Linux 2023, EC2, Nginx, systemd

## 로컬 실행

### 백엔드

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
cd ..
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

### 프론트엔드

```powershell
cd frontend
npm ci
npm run dev
```

브라우저에서 Vite 개발 서버 주소로 접속하고 데모 스캔을 확인할 수 있습니다.

## 빌드

```powershell
npm run build --prefix frontend
```

## 배포

EC2 배포 절차와 VPC, 보안 그룹, IAM 역할 설정은 [deploy/DEPLOY_GUIDE.md](deploy/DEPLOY_GUIDE.md)를 참고하세요.

## 보안

- 클라우드 인증 키는 서버에 저장하지 않고 실시간 조회에 사용합니다.
- AWS 장기 액세스 키 대신 EC2 IAM 역할 사용을 권장합니다.
- GCP 서비스 계정 JSON과 Azure Client Secret은 공개 저장소에 올리지 않습니다.
- 외부 접근은 기본적으로 Nginx HTTP 80 포트로 제한하고 백엔드 8000 포트는 공개하지 않습니다.

