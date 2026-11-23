from typing import Any, Dict, List

from ..pricing import calculate_monthly_cost, get_hourly_cost
from ..schemas import CloudProvider, ResourceItem
from . import ScanError


def scan_gcp_resources(
    service_account_info: Dict[str, Any],
    project_id: str,
    zone: str,
) -> List[ResourceItem]:
    try:
        from google.cloud import compute_v1
        from google.oauth2 import service_account
    except ImportError as exc:
        raise ScanError("GCP SDK가 설치되지 않았습니다. requirements.txt를 설치하세요.") from exc

    resources: List[ResourceItem] = []
    try:
        credentials = service_account.Credentials.from_service_account_info(
            service_account_info
        )
        instances_client = compute_v1.InstancesClient(credentials=credentials)
        for instance in instances_client.list(project=project_id, zone=zone):
            name = instance.name or "unknown"
            machine_type = (instance.machine_type or "unknown").rsplit("/", 1)[-1]
            status = instance.status or "UNKNOWN"
            hourly_cost = (
                get_hourly_cost("gcp", "compute", machine_type)
                if status == "RUNNING"
                else 0.0
            )
            resources.append(
                ResourceItem(
                    provider=CloudProvider.GCP,
                    service="compute",
                    resource_id=f"{project_id}/{zone}/{name}",
                    name=name,
                    region=zone,
                    status=status,
                    instance_type=machine_type,
                    hourly_cost=hourly_cost,
                    monthly_cost=calculate_monthly_cost(hourly_cost),
                    is_leak=False,
                    leak_reason=(
                        "가격 매핑이 없어 예상 비용을 산정할 수 없습니다."
                        if status == "RUNNING" and hourly_cost == 0
                        else None
                    ),
                    cli_cleanup_cmd=(
                        f"gcloud compute instances delete {name} --zone={zone} "
                        f"--project={project_id} --quiet"
                    ),
                )
            )

        region = zone.rsplit("-", 1)[0]
        addresses_client = compute_v1.AddressesClient(credentials=credentials)
        for address in addresses_client.list(project=project_id, region=region):
            if address.status != "RESERVED":
                continue

            name = address.name or "unknown"
            hourly_cost = get_hourly_cost("gcp", "network", "unattached_static_ip")
            resources.append(
                ResourceItem(
                    provider=CloudProvider.GCP,
                    service="network",
                    resource_id=f"{project_id}/{region}/{name}",
                    name=address.address or name,
                    region=region,
                    status="RESERVED",
                    instance_type="unattached_static_ip",
                    hourly_cost=hourly_cost,
                    monthly_cost=calculate_monthly_cost(hourly_cost),
                    is_leak=True,
                    leak_reason="연결되지 않은 예약 외부 고정 IP로 시간당 과금이 발생할 수 있습니다.",
                    cli_cleanup_cmd=(
                        f"gcloud compute addresses delete {name} --region={region} "
                        f"--project={project_id} --quiet"
                    ),
                )
            )
    except Exception as exc:
        raise ScanError(f"GCP 스캔 실패: {exc}") from exc

    return resources