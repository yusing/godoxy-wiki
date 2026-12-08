import { DocsLayout } from "fumadocs-ui/layouts/docs";
import { notFound } from "next/navigation";
import { type VersionOption, VersionSelect } from "@/components/version-select";
import { baseOptions } from "@/lib/layout.shared";
import { getSource } from "@/lib/source";
import { latestVersion, versions } from "@/lib/versions";

const versionOptions: VersionOption[] = [
  { id: latestVersion, label: "Latest", detail: "main" },
  ...versions.map(({ id, release }) => ({ id, label: id, detail: release })),
];

export default async function Layout({
  children,
  params,
}: LayoutProps<"/v/[version]/docs">) {
  const { version } = await params;
  const source = getSource(version);
  if (!source) notFound();

  return (
    <DocsLayout
      tree={source.getPageTree()}
      {...baseOptions()}
      sidebar={{
        banner: <VersionSelect current={version} options={versionOptions} />,
      }}
    >
      {children}
    </DocsLayout>
  );
}
