import { useState } from "react";
import { AlertCircle, KeyRound, LockKeyhole, X } from "lucide-react";

const initialForm = {
  aws_access_key_id: "",
  aws_secret_access_key: "",
  aws_region: "ap-northeast-2",
  gcp_service_account_json: "",
  gcp_project_id: "",
  gcp_zone: "asia-northeast3-a",
  azure_tenant_id: "",
  azure_client_id: "",
  azure_client_secret: "",
  azure_subscription_id: "",
};

export default function AccountModal({ onClose, onConnect }) {
  const [provider, setProvider] = useState("aws");
  const [awsAuthMethod, setAwsAuthMethod] = useState("keys");
  const [form, setForm] = useState(initialForm);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const update = (key) => (event) => {
    setForm((current) => ({ ...current, [key]: event.target.value }));
    setError("");
  };

  async function submit(event) {
    event.preventDefault();
    setError("");
    let payload;
    if (provider === "aws") {
      if (awsAuthMethod === "instance-role") {
        payload = {
          aws_use_instance_role: true,
          aws_region: form.aws_region.trim(),
        };
        if (!payload.aws_region) {
          setError("AWS 리전을 입력해 주세요.");
          return;
        }
      } else {
        payload = {
          aws_access_key_id: form.aws_access_key_id.trim(),
          aws_secret_access_key: form.aws_secret_access_key,
          aws_region: form.aws_region.trim(),
        };
        if (!payload.aws_access_key_id || !payload.aws_secret_access_key || !payload.aws_region) {
          setError("AWS 인증 정보와 리전을 모두 입력해 주세요.");
          return;
        }
      }
      if (!payload.aws_region) {
        setError("AWS 리전을 입력해 주세요.");
        return;
      }
    } else if (provider === "gcp") {
      let serviceAccount;
      try {
        serviceAccount = JSON.parse(form.gcp_service_account_json);
      } catch {
        setError("Service Account JSON 형식을 확인해 주세요.");
        return;
      }
      if (!form.gcp_project_id.trim() || !form.gcp_zone.trim()) {
        setError("GCP 프로젝트 ID와 Zone을 입력해 주세요.");
        return;
      }
      payload = {
        gcp_service_account_json: serviceAccount,
        gcp_project_id: form.gcp_project_id.trim(),
        gcp_zone: form.gcp_zone.trim(),
      };
    } else {
      payload = {
        azure_tenant_id: form.azure_tenant_id.trim(),
        azure_client_id: form.azure_client_id.trim(),
        azure_client_secret: form.azure_client_secret,
        azure_subscription_id: form.azure_subscription_id.trim(),
      };
      if (
        !payload.azure_tenant_id
        || !payload.azure_client_id
        || !payload.azure_client_secret
        || !payload.azure_subscription_id
      ) {
        setError("Azure Tenant ID, Client ID, Client Secret, Subscription ID를 모두 입력해 주세요.");
        return;
      }
    }

    setSubmitting(true);
    try {
      await onConnect(payload);
      setForm(initialForm);
    } catch (requestError) {
      setError(requestError.message || "클라우드 계정을 확인하지 못했습니다.");
    } finally {
      setSubmitting(false);
    }
  }

  function close() {
    setForm(initialForm);
    onClose();
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <section className="account-modal" role="dialog" aria-modal="true" aria-labelledby="account-title">
        <div className="modal-topline">
          <div className="modal-title-icon"><KeyRound size={19} /></div>
          <button className="icon-button modal-close" onClick={close} aria-label="모달 닫기"><X size={19} /></button>
        </div>
        <span className="section-kicker">SECURE CONNECTION</span>
        <h2 id="account-title">클라우드 계정 연동</h2>
        <p className="modal-intro">AWS, GCP, Azure를 차례로 조회하면 결과를 한 화면에서 함께 볼 수 있습니다.</p>

        <div className="provider-tabs" role="tablist" aria-label="클라우드 제공사">
          <button className={provider === "aws" ? "provider-tab selected" : "provider-tab"} onClick={() => { setProvider("aws"); setError(""); }} role="tab" aria-selected={provider === "aws"}>
            <span className="provider-dot aws-dot" /> AWS
          </button>
          <button className={provider === "gcp" ? "provider-tab selected" : "provider-tab"} onClick={() => { setProvider("gcp"); setError(""); }} role="tab" aria-selected={provider === "gcp"}>
            <span className="provider-dot gcp-dot" /> GCP
          </button>
          <button className={provider === "azure" ? "provider-tab selected" : "provider-tab"} onClick={() => { setProvider("azure"); setError(""); }} role="tab" aria-selected={provider === "azure"}>
            <span className="provider-dot azure-dot" /> Azure
          </button>
        </div>

        <form className="account-form" onSubmit={submit}>
          {provider === "aws" ? (
            <>
              <span className="field-label">인증 방식</span>
              <div className="auth-mode-toggle" role="group" aria-label="AWS 인증 방식">
                <button type="button" className={awsAuthMethod === "keys" ? "auth-mode selected" : "auth-mode"} onClick={() => { setAwsAuthMethod("keys"); setError(""); }}>액세스 키</button>
                <button type="button" className={awsAuthMethod === "instance-role" ? "auth-mode selected" : "auth-mode"} onClick={() => { setAwsAuthMethod("instance-role"); setError(""); }}>EC2 IAM 역할</button>
              </div>
              {awsAuthMethod === "keys" ? (
                <>
                  <label className="field-label" htmlFor="aws-key">Access Key ID</label>
                  <input id="aws-key" autoComplete="off" value={form.aws_access_key_id} onChange={update("aws_access_key_id")} placeholder="AKIA..." />
                  <label className="field-label" htmlFor="aws-secret">Secret Access Key</label>
                  <input id="aws-secret" type="password" autoComplete="new-password" value={form.aws_secret_access_key} onChange={update("aws_secret_access_key")} placeholder="시크릿 키 입력" />
                </>
              ) : (
                <div className="role-auth-note">
                  EC2에 CloudGuard IAM 역할을 연결한 경우에 사용합니다. 로컬 PC에서는 동작하지 않습니다.
                </div>
              )}
              <label className="field-label" htmlFor="aws-region">Region</label>
              <input id="aws-region" value={form.aws_region} onChange={update("aws_region")} placeholder="ap-northeast-2" />
            </>
          ) : provider === "gcp" ? (
            <>
              <label className="field-label" htmlFor="gcp-json">Service Account JSON</label>
              <textarea id="gcp-json" className="json-input" spellCheck="false" value={form.gcp_service_account_json} onChange={update("gcp_service_account_json")} placeholder={'{\n  "type": "service_account",\n  ...\n}'} />
              <label className="field-label" htmlFor="gcp-project">Project ID</label>
              <input id="gcp-project" value={form.gcp_project_id} onChange={update("gcp_project_id")} placeholder="my-cloud-project" />
              <label className="field-label" htmlFor="gcp-zone">Zone</label>
              <input id="gcp-zone" value={form.gcp_zone} onChange={update("gcp_zone")} placeholder="asia-northeast3-a" />
            </>
          ) : (
            <>
              <label className="field-label" htmlFor="azure-tenant-id">Tenant ID</label>
              <input id="azure-tenant-id" autoComplete="off" value={form.azure_tenant_id} onChange={update("azure_tenant_id")} placeholder="Entra ID Directory (tenant) ID" />
              <label className="field-label" htmlFor="azure-client-id">Client ID</label>
              <input id="azure-client-id" autoComplete="off" value={form.azure_client_id} onChange={update("azure_client_id")} placeholder="Application (client) ID" />
              <label className="field-label" htmlFor="azure-client-secret">Client Secret</label>
              <input id="azure-client-secret" type="password" autoComplete="new-password" value={form.azure_client_secret} onChange={update("azure_client_secret")} placeholder="Client secret value" />
              <label className="field-label" htmlFor="azure-subscription-id">Subscription ID</label>
              <input id="azure-subscription-id" autoComplete="off" value={form.azure_subscription_id} onChange={update("azure_subscription_id")} placeholder="Azure 구독 ID" />
            </>
          )}

          <div className="security-note">
            <LockKeyhole size={17} />
            <span>입력된 인증 키는 서버에 저장되지 않고 실시간 조회 후 즉시 메모리에서 파기됩니다.</span>
          </div>
          {error && <div className="form-error"><AlertCircle size={16} />{error}</div>}
          <button className="button button-primary modal-submit" type="submit" disabled={submitting}>
            {submitting ? <span className="button-spinner" /> : <KeyRound size={16} />}
            {submitting ? "리소스 조회 중..." : "인증 후 리소스 조회"}
          </button>
        </form>
      </section>
    </div>
  );
}