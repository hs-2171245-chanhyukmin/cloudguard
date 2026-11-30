from typing import Optional


# Indicative USD on-demand rates; actual prices vary by region and configuration.
HOURLY_PRICING_USD = {
    "aws:ec2:t2.micro": 0.0116,
    "aws:ec2:t3.micro": 0.0104,
    "aws:ec2:t3.small": 0.0208,
    "aws:ec2:t3.medium": 0.0416,
    "aws:ec2:t3.large": 0.0832,
    "gcp:compute:e2-micro": 0.0084,
    "gcp:compute:e2-small": 0.01675,
    "gcp:compute:e2-medium": 0.0335,
    "aws:rds:db.t3.micro": 0.017,
    "aws:rds:db.t3.small": 0.034,
    "aws:rds:db.t3.medium": 0.068,
    "gcp:cloud_sql:db-f1-micro": 0.025,
    "gcp:cloud_sql:db-g1-small": 0.05,
    "azure:virtual_machine:standard_b1s": 0.012,
    "azure:virtual_machine:standard_b1ms": 0.015,
    "azure:virtual_machine:standard_b2s": 0.0416,
    "azure:virtual_machine:standard_b2ms": 0.0832,
    "cloud:network:unattached_static_ip": 0.005,
}


def get_hourly_cost(
    provider: str, service: str, instance_type: Optional[str] = None
) -> float:
    if service == "network" and instance_type == "unattached_static_ip":
        return HOURLY_PRICING_USD["cloud:network:unattached_static_ip"]

    if instance_type is None:
        return 0.0

    key = f"{provider.lower()}:{service.lower()}:{instance_type.lower()}"
    return HOURLY_PRICING_USD.get(key, 0.0)


def calculate_monthly_cost(hourly_cost: float) -> float:
    return round(hourly_cost * 730, 2)