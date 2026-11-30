import re
from typing import List

from ..pricing import calculate_monthly_cost, get_hourly_cost
from ..schemas import CloudProvider, ResourceItem
from . import ScanError


def scan_azure_resources(
    tenant_id: str,
    client_id: str,
    client_secret: str,
    subscription_id: str,
) -> List[ResourceItem]:
    try:
        from azure.identity import ClientSecretCredential
        from azure.mgmt.compute import ComputeManagementClient
        from azure.mgmt.network import NetworkManagementClient
    except ImportError as exc:
        raise ScanError("Azure SDK가 설치되지 않았습니다. requirements.txt를 설치하세요.") from exc

    resources: List[ResourceItem] = []
    try:
        credential = ClientSecretCredential(
            tenant_id=tenant_id,
            client_id=client_id,
            client_secret=client_secret,
        )
        compute = ComputeManagementClient(credential, subscription_id)
        network = NetworkManagementClient(credential, subscription_id)

        for vm in compute.virtual_machines.list_all():
            resource_id = vm.id or ""
            group_match = re.search(r"/resourceGroups/([^/]+)", resource_id, re.IGNORECASE)
            if not vm.name or not group_match:
                continue

            resource_group = group_match.group(1)
            view = compute.virtual_machines.instance_view(resource_group, vm.name)
            power_state = next(
                (
                    status.code.rsplit("/", 1)[-1].lower()
                    for status in (view.statuses or [])
                    if status.code and status.code.lower().startswith("powerstate/")
                ),
                "unknown",
            )
            vm_size = vm.hardware_profile.vm_size if vm.hardware_profile else None
            instance_type = vm_size or "unknown"
            hourly_cost = (
                get_hourly_cost("azure", "virtual_machine", instance_type)
                if power_state == "running"
                else 0.0
            )
            resources.append(
                ResourceItem(
                    provider=CloudProvider.AZURE,
                    service="virtual_machine",
                    resource_id=resource_id,
                    name=vm.name,
                    region=vm.location or "unknown",
                    status=power_state,
                    instance_type=instance_type,
                    hourly_cost=hourly_cost,
                    monthly_cost=calculate_monthly_cost(hourly_cost),
                    is_leak=False,
                    cli_cleanup_cmd=(
                        f"az vm deallocate --ids {resource_id} "
                        f"--subscription {subscription_id}"
                    ),
                )
            )

        for public_ip in network.public_ip_addresses.list_all():
            if public_ip.ip_configuration is not None:
                continue

            resource_id = public_ip.id or ""
            if not resource_id:
                continue
            name = public_ip.name or resource_id.rsplit("/", 1)[-1]
            hourly_cost = get_hourly_cost(
                "azure", "network", "unattached_static_ip"
            )
            resources.append(
                ResourceItem(
                    provider=CloudProvider.AZURE,
                    service="network",
                    resource_id=resource_id,
                    name=public_ip.ip_address or name,
                    region=public_ip.location or "unknown",
                    status="unassociated",
                    instance_type="unattached_static_ip",
                    hourly_cost=hourly_cost,
                    monthly_cost=calculate_monthly_cost(hourly_cost),
                    is_leak=True,
                    leak_reason="연결되지 않은 Azure Public IP로 과금이 발생할 수 있습니다.",
                    cli_cleanup_cmd=(
                        f"az network public-ip delete --ids {resource_id} "
                        f"--subscription {subscription_id} --yes"
                    ),
                )
            )
    except Exception as exc:
        raise ScanError(f"Azure 스캔 실패: {exc}") from exc

    return resources