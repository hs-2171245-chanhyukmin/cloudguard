from datetime import datetime, timedelta, timezone
from typing import List, Optional

from ..pricing import calculate_monthly_cost, get_hourly_cost
from ..schemas import CloudProvider, ResourceItem
from . import ScanError


LONG_RUNNING_DAYS = 30


def scan_aws_resources(
    aws_access_key_id: Optional[str],
    aws_secret_access_key: Optional[str],
    region: str,
) -> List[ResourceItem]:
    if bool(aws_access_key_id) != bool(aws_secret_access_key):
        raise ScanError("AWS Access Key ID와 Secret Access Key를 함께 입력해야 합니다.")

    try:
        import boto3
        from botocore.exceptions import ClientError
    except ImportError as exc:
        raise ScanError("AWS SDK가 설치되지 않았습니다. requirements.txt를 설치하세요.") from exc

    resources: List[ResourceItem] = []
    try:
        session_options = {"region_name": region}
        if aws_access_key_id and aws_secret_access_key:
            session_options.update(
                aws_access_key_id=aws_access_key_id,
                aws_secret_access_key=aws_secret_access_key,
            )
        session = boto3.Session(**session_options)
        ec2 = session.client("ec2")
        for page in ec2.get_paginator("describe_instances").paginate():
            for reservation in page.get("Reservations", []):
                for instance in reservation.get("Instances", []):
                    if instance.get("State", {}).get("Name") != "running":
                        continue

                    instance_id = instance["InstanceId"]
                    instance_type = instance.get("InstanceType", "unknown")
                    hourly_cost = get_hourly_cost("aws", "ec2", instance_type)
                    warnings = []
                    if instance_type not in {"t2.micro", "t3.micro"}:
                        warnings.append("t2.micro/t3.micro 외 유료 스펙의 인스턴스입니다.")

                    launch_time = instance.get("LaunchTime")
                    if isinstance(launch_time, datetime):
                        if launch_time.tzinfo is None:
                            launch_time = launch_time.replace(tzinfo=timezone.utc)
                        if datetime.now(timezone.utc) - launch_time >= timedelta(
                            days=LONG_RUNNING_DAYS
                        ):
                            warnings.append(f"{LONG_RUNNING_DAYS}일 이상 실행 중입니다.")
                    if hourly_cost == 0:
                        warnings.append("가격 매핑이 없어 예상 비용을 산정할 수 없습니다.")

                    name = next(
                        (
                            tag["Value"]
                            for tag in instance.get("Tags", [])
                            if tag.get("Key") == "Name"
                        ),
                        instance_id,
                    )
                    resources.append(
                        ResourceItem(
                            provider=CloudProvider.AWS,
                            service="ec2",
                            resource_id=instance_id,
                            name=name,
                            region=region,
                            status="running",
                            instance_type=instance_type,
                            hourly_cost=hourly_cost,
                            monthly_cost=calculate_monthly_cost(hourly_cost),
                            is_leak=bool(warnings),
                            leak_reason=" ".join(warnings) or None,
                            cli_cleanup_cmd=(
                                f"aws ec2 terminate-instances --instance-ids {instance_id} "
                                f"--region {region}"
                            ),
                        )
                    )

        address_response = ec2.describe_addresses()
        for address in address_response.get("Addresses", []):
            if address.get("AssociationId"):
                continue

            allocation_id = address.get("AllocationId", address.get("PublicIp", "unknown"))
            hourly_cost = get_hourly_cost("aws", "network", "unattached_static_ip")
            resources.append(
                ResourceItem(
                    provider=CloudProvider.AWS,
                    service="network",
                    resource_id=allocation_id,
                    name=address.get("PublicIp", allocation_id),
                    region=region,
                    status="unassociated",
                    instance_type="unattached_static_ip",
                    hourly_cost=hourly_cost,
                    monthly_cost=calculate_monthly_cost(hourly_cost),
                    is_leak=True,
                    leak_reason="인스턴스에 연결되지 않은 미사용 고정 IP (시간당 과금 발생)",
                    cli_cleanup_cmd=(
                        f"aws ec2 release-address --allocation-id {allocation_id} "
                        f"--region {region}"
                    )
                )
            )

        rds = session.client("rds")
        for page in rds.get_paginator("describe_db_instances").paginate():
            for database in page.get("DBInstances", []):
                if database.get("DBInstanceStatus") != "available":
                    continue

                identifier = database["DBInstanceIdentifier"]
                instance_type = database.get("DBInstanceClass", "unknown")
                hourly_cost = get_hourly_cost("aws", "rds", instance_type)
                resources.append(
                    ResourceItem(
                        provider=CloudProvider.AWS,
                        service="rds",
                        resource_id=database.get("DbiResourceId", identifier),
                        name=identifier,
                        region=region,
                        status="available",
                        instance_type=instance_type,
                        hourly_cost=hourly_cost,
                        monthly_cost=calculate_monthly_cost(hourly_cost),
                        is_leak=False,
                        leak_reason=(
                            "가격 매핑이 없어 예상 비용을 산정할 수 없습니다."
                            if hourly_cost == 0
                            else None
                        ),
                        cli_cleanup_cmd=(
                            f"aws rds stop-db-instance --db-instance-identifier {identifier} "
                            f"--region {region}"
                        ),
                    )
                )
    except ClientError as exc:
        error = exc.response.get("Error", {})
        code = error.get("Code", "ClientError")
        message = error.get("Message", "AWS API 요청이 거부되었습니다.")
        raise ScanError(f"AWS 스캔 실패 ({code}): {message}") from exc
    except Exception as exc:
        raise ScanError(f"AWS 스캔 중 오류가 발생했습니다: {exc}") from exc

    return resources