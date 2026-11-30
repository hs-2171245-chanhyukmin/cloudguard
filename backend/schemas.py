from datetime import datetime
from enum import Enum
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, SecretStr, model_validator


class CloudProvider(str, Enum):
    AWS = "aws"
    GCP = "gcp"
    AZURE = "azure"


class ResourceItem(BaseModel):
    provider: CloudProvider
    service: str
    resource_id: str
    name: str
    region: str
    status: str
    instance_type: Optional[str] = None
    hourly_cost: float
    monthly_cost: float
    is_leak: bool
    leak_reason: Optional[str] = None
    cli_cleanup_cmd: Optional[str] = None


class ScanRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    aws_access_key_id: Optional[SecretStr] = None
    aws_secret_access_key: Optional[SecretStr] = None
    aws_region: Optional[str] = None
    aws_use_instance_role: bool = False
    gcp_service_account_json: Optional[Dict[str, Any]] = None
    gcp_project_id: Optional[str] = None
    gcp_zone: Optional[str] = None
    azure_tenant_id: Optional[str] = None
    azure_client_id: Optional[str] = None
    azure_client_secret: Optional[SecretStr] = None
    azure_subscription_id: Optional[str] = None

    @model_validator(mode="after")
    def validate_credentials(self) -> "ScanRequest":
        aws_key = (
            self.aws_access_key_id.get_secret_value().strip()
            if self.aws_access_key_id
            else ""
        )
        aws_secret = (
            self.aws_secret_access_key.get_secret_value().strip()
            if self.aws_secret_access_key
            else ""
        )
        aws_region = (self.aws_region or "").strip()
        aws_has_keys = bool(aws_key or aws_secret)
        aws_present = bool(aws_has_keys or aws_region or self.aws_use_instance_role)
        aws_complete = bool(aws_key and aws_secret and aws_region)
        aws_role_complete = bool(self.aws_use_instance_role and aws_region)

        if self.aws_use_instance_role and aws_has_keys:
            raise ValueError("EC2 IAM 역할 모드에서는 액세스 키를 함께 입력할 수 없습니다.")

        gcp_present = (
            self.gcp_service_account_json is not None
            or bool(self.gcp_project_id)
            or bool(self.gcp_zone)
        )
        gcp_complete = bool(
            self.gcp_service_account_json
            and (self.gcp_project_id or "").strip()
            and (self.gcp_zone or "").strip()
        )
        azure_present = any(
            value
            for value in (
                self.azure_tenant_id,
                self.azure_client_id,
                self.azure_subscription_id,
                self.azure_client_secret.get_secret_value()
                if self.azure_client_secret
                else "",
            )
        )
        azure_complete = bool(
            (self.azure_tenant_id or "").strip()
            and (self.azure_client_id or "").strip()
            and self.azure_client_secret
            and self.azure_client_secret.get_secret_value().strip()
            and (self.azure_subscription_id or "").strip()
        )

        if (
            (aws_present and not (aws_complete or aws_role_complete))
            or (gcp_present and not gcp_complete)
            or (azure_present and not azure_complete)
        ):
            raise ValueError("입력한 클라우드의 인증 정보와 리전/프로젝트 정보를 모두 입력해야 합니다.")
        if not (aws_complete or aws_role_complete or gcp_complete or azure_complete):
            raise ValueError("AWS, GCP 또는 Azure 인증 정보를 입력해야 합니다.")
        return self


class ScanResponse(BaseModel):
    scanned_at: datetime
    resources: List[ResourceItem]
    total_monthly_cost: float
    total_resources: int
    leak_count: int
    potential_savings: float