import { DocsBody, DocsPage, DocsTitle } from "fumadocs-ui/layouts/docs/page";
import Link from "next/link";

// Rendered inside the docs layout, so the sidebar and version dropdown stay
// available when a page does not exist in the selected version.
export default function NotFound() {
  return (
    <DocsPage>
      <DocsTitle>Page not found</DocsTitle>
      <DocsBody>
        <p>
          This page is not part of the selected docs version. Choose another
          version in the sidebar, or{" "}
          <Link href="/docs/godoxy/Setup">start from Setup</Link>.
        </p>
      </DocsBody>
    </DocsPage>
  );
}
