import usage from "../usage.js";
import dataset from "../service-usage.json" with { type: "json" };

const dashboard = JSON.stringify(usage.buildDashboard(dataset));

export function GET() {
  return new Response(dashboard, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export function HEAD() {
  return new Response(null, { headers: GET().headers });
}
