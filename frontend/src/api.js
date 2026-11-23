import axios from "axios";

const api = axios.create({
  baseURL: "/api",
  timeout: 60000,
  headers: { "Content-Type": "application/json" },
});

export async function getDemoScan() {
  const { data } = await api.get("/scan/demo");
  return data;
}

export async function postLiveScan(payload) {
  const { data } = await api.post("/scan/live", payload);
  return data;
}