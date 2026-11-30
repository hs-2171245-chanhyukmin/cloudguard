from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from .pricing import calculate_monthly_cost
from .scanners import ScanError
from .scanners.aws_scanner import scan_aws_resources
from .scanners.azure_scanner import scan_azure_resources
from .scanners.gcp_scanner import scan_gcp_resources
from .schemas import CloudProvider, ResourceItem, ScanRequest, ScanResponse


app = FastAPI(
    title="CloudGuard API",
    version="0.1.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

api = APIRouter(prefix="/api")


def make_resource(
    *,
    provider: CloudProvider,
    service: str,
    resource_id: str,
    name: str,
    region: str,
    status: str,
    instance_type: str,
    hourly_cost: float,
    is_leak: bool,
    leak_reason: str = "",
    cli_cleanup_cmd: str = "",
) -> ResourceItem:
    return ResourceItem(
        provider=provider,
        service=service,
        resource_id=resource_id,
        name=name,
        region=region,
        status=status,
        instance_type=instance_type,
        hourly_cost=hourly_cost,
        monthly_cost=calculate_monthly_cost(hourly_cost),
        is_leak=is_leak,
        leak_reason=leak_reason or None,
        cli_cleanup_cmd=cli_cleanup_cmd or None,
    )


def demo_resources() -> List[ResourceItem]:
    return [
        make_resource(
            provider=CloudProvider.AWS,
            service="ec2",
            resource_id="i-0a1b2c3d4e5f67890",
            name="production-api-1",
            region="us-east-1",
            status="running",
            instance_type="t3.micro",
            hourly_cost=0.0104,
            is_leak=False,
        ),
        make_resource(
            provider=CloudProvider.GCP,
            service="compute",
            resource_id="projects/demo/zones/us-central1-a/instances/web-prod-1",
            name="web-prod-1",
            region="us-central1-a",
            status="RUNNING",
            instance_type="e2-small",
            hourly_cost=0.01675,
            is_leak=False,
        ),
        make_resource(
            provider=CloudProvider.AZURE,
            service="virtual_machine",
            resource_id="/subscriptions/demo/resourceGroups/prod/providers/Microsoft.Compute/virtualMachines/worker-prod-1",
            name="worker-prod-1",
            region="eastus",
            status="running",
            instance_type="Standard_B1s",
            hourly_cost=0.012,
            is_leak=False,
        ),
        make_resource(
            provider=CloudProvider.AWS,
            service="network",
            resource_id="eipalloc-0123456789abcdef0",
            name="orphaned-eip",
            region="us-east-1",
            status="unassociated",
            instance_type="unattached_static_ip",
            hourly_cost=0.005,
            is_leak=True,
            leak_reason="연결된 인스턴스가 없는 Elastic IP입니다.",
            cli_cleanup_cmd="aws ec2 release-address --allocation-id eipalloc-0123456789abcdef0",
        ),
        make_resource(
            provider=CloudProvider.AWS,
            service="rds",
            resource_id="db-TEST1234567890",
            name="legacy-test-db",
            region="us-east-1",
            status="available",
            instance_type="db.t3.micro",
            hourly_cost=0.017,
            is_leak=True,
            leak_reason="테스트용 RDS 데이터베이스가 계속 실행 중입니다.",
            cli_cleanup_cmd="aws rds stop-db-instance --db-instance-identifier legacy-test-db",
        ),
        make_resource(
            provider=CloudProvider.GCP,
            service="network",
            resource_id="projects/demo/regions/us-central1/addresses/unused-ip",
            name="unused-static-ip",
            region="us-central1",
            status="RESERVED",
            instance_type="unattached_static_ip",
            hourly_cost=0.005,
            is_leak=True,
            leak_reason="어떤 리소스에도 연결되지 않은 예약 외부 IP입니다.",
            cli_cleanup_cmd="gcloud compute addresses delete unused-ip --region=us-central1",
        ),
        make_resource(
            provider=CloudProvider.GCP,
            service="cloud_sql",
            resource_id="demo-project:us-central1:qa-sql",
            name="qa-sql",
            region="us-central1",
            status="RUNNABLE",
            instance_type="db-f1-micro",
            hourly_cost=0.025,
            is_leak=True,
            leak_reason="사용하지 않는 QA Cloud SQL 인스턴스가 실행 중입니다.",
            cli_cleanup_cmd="gcloud sql instances patch qa-sql --activation-policy=NEVER",
        ),
    ]


@api.get("/health")
def health() -> dict:
    return {"status": "ok", "service": "CloudGuard API"}


@api.get("/scan/demo", response_model=ScanResponse)
def scan_demo() -> ScanResponse:
    resources = demo_resources()
    return ScanResponse(
        scanned_at=datetime.now(timezone.utc),
        resources=resources,
        total_monthly_cost=round(sum(item.monthly_cost for item in resources), 2),
        total_resources=len(resources),
        leak_count=sum(item.is_leak for item in resources),
        potential_savings=round(
            sum(item.monthly_cost for item in resources if item.is_leak), 2
        ),
    )


@api.post("/scan/live", response_model=ScanResponse)
def scan_live(request: ScanRequest) -> ScanResponse:
    resources: List[ResourceItem] = []
    try:
        if request.aws_region and (
            request.aws_use_instance_role
            or (request.aws_access_key_id and request.aws_secret_access_key)
        ):
            resources.extend(
                scan_aws_resources(
                    aws_access_key_id=(
                        request.aws_access_key_id.get_secret_value()
                        if request.aws_access_key_id
                        else None
                    ),
                    aws_secret_access_key=(
                        request.aws_secret_access_key.get_secret_value()
                        if request.aws_secret_access_key
                        else None
                    ),
                    region=request.aws_region,
                )
            )
        if (
            request.gcp_service_account_json
            and request.gcp_project_id
            and request.gcp_zone
        ):
            resources.extend(
                scan_gcp_resources(
                    service_account_info=request.gcp_service_account_json,
                    project_id=request.gcp_project_id,
                    zone=request.gcp_zone,
                )
            )
        if (
            request.azure_tenant_id
            and request.azure_client_id
            and request.azure_client_secret
            and request.azure_subscription_id
        ):
            resources.extend(
                scan_azure_resources(
                    tenant_id=request.azure_tenant_id,
                    client_id=request.azure_client_id,
                    client_secret=request.azure_client_secret.get_secret_value(),
                    subscription_id=request.azure_subscription_id,
                )
            )
    except ScanError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    return ScanResponse(
        scanned_at=datetime.now(timezone.utc),
        resources=resources,
        total_monthly_cost=round(sum(item.monthly_cost for item in resources), 2),
        total_resources=len(resources),
        leak_count=sum(item.is_leak for item in resources),
        potential_savings=round(
            sum(item.monthly_cost for item in resources if item.is_leak), 2
        ),
    )


app.include_router(api)