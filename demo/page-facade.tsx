// A static page on the `/page` facade and page.css alone, as a docs page uses them: no shell, no editor and no graph
// views, no ThemeProvider (the page's own data-theme). `page.html?theme=light|dark`; &dialog=1 opens the dialog.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import "kosmeo-view/style.css";
import "../src/styles/page-sheet.css";
import { Button, DataTable, Dialog, Fold, JsonView, Page, PageSection, ResultsTable } from "../src/entries/page.js";
import { resultsSample } from "./sample.js";
import "./demo.css";

const params = new URLSearchParams(location.search);
document.documentElement.dataset.theme = params.get("theme") === "light" ? "light" : "dark";
const result = resultsSample();
const releases = [
  { version: "0.6.0", entries: "By function, two facades" },
  { version: "0.5.2", entries: "One root" },
];

function PageFacade() {
  const [open, setOpen] = useState(params.get("dialog") === "1");
  return (
    <div className="gu-root demo-page-facade">
      <Page title="Results on a page" meta="The /page facade" actions={<Button onClick={() => setOpen(true)}>Open dialog</Button>}>
        <PageSection title="Table">
          <ResultsTable result={result} />
        </PageSection>
        <PageSection title="JSON">
          <JsonView value={{ name: "Richard", role: "CEO", city: "Palo Alto", tags: ["founder"] }} />
        </PageSection>
        <PageSection title="Releases">
          <DataTable label="Releases" rowKey={(r) => r.version} rows={releases} columns={[{ key: "version", header: "Version", render: (r) => r.version }, { key: "entries", header: "Entries", render: (r) => r.entries }]} />
          <Fold title="More" defaultOpen>
            <p>Every import from the root keeps working.</p>
          </Fold>
        </PageSection>
      </Page>
      <Dialog open={open} onClose={() => setOpen(false)} title="A dialog on a page" footer={<Button onClick={() => setOpen(false)}>Close</Button>}>
        <p className="gu-dialog-text">Styled by page.css, without the shell.</p>
      </Dialog>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<PageFacade />);
