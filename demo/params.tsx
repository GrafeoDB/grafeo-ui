import { useState } from "react";
import { paramsJson, QueryParameters } from "../src/index.js";

// ?part=params: a saved query's parameters, one of each type a row offers, under the query editor's width, and the
// JSON an app would send as grafeo-server's `params` (&empty=1 starts with none)

const SAVED: Record<string, unknown> = {
  name: "Richard",
  limit: 25,
  id: 9007199254740993n,
  score: { $float: 2 },
  active: true,
  manager: null,
  office: { $point: { crs: "wgs-84", longitude: -122.143, latitude: 37.4419 } },
  since: { $timestamp_us: 1797767203123456 },
  tags: ["founder", "ceo"],
};

export function ParamsPart() {
  const empty = new URLSearchParams(location.search).has("empty");
  const start = empty ? {} : SAVED;
  const [params, setParams] = useState<Record<string, unknown> | null>(start);
  return (
    <div className="demo-params">
      <QueryParameters
        defaultValue={start}
        onChange={(next) => {
          setParams(next);
          window.__gu = { ...window.__gu, params: next };
        }}
      />
      <pre className="demo-params-sent" aria-label="Sent params">
        {params === null ? "A row does not read yet." : paramsJson(params)}
      </pre>
    </div>
  );
}
