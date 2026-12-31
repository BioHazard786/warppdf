import { createFileRoute, notFound } from "@tanstack/react-router";

import { InvoiceTool } from "@/components/invoice";
import { ToolPage } from "@/components/tool-page";
import { allTools, invoiceTools, tools } from "@/tools";

export const Route = createFileRoute("/$tool")({
  loader: ({ params }) => {
    const tool = allTools.find((t) => t.slug === params.tool);
    if (!tool) throw notFound();
    // Only the slug: loader data is serialized into the page, and the tool holds its icon component.
    return tool.slug;
  },
  head: ({ loaderData: slug }) => {
    const tool = allTools.find((t) => t.slug === slug);
    if (!tool) return {};
    const title = `${tool.name} · Warppdf`;
    const description = `${tool.tagline} Runs on your device, so your data is never uploaded.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
      ],
    };
  },
  component: Page,
});

function Page() {
  const slug = Route.useLoaderData();
  const tool = allTools.find((t) => t.slug === slug)!;
  const pdfTool = tools.find((t) => t.slug === slug);
  const invoiceTool = invoiceTools.find((t) => t.slug === slug);
  return (
    <div className="mx-auto flex w-full flex-col gap-8">
      <header className="flex min-w-0 flex-col gap-2">
        <h1 className="truncate font-serif text-2xl tracking-tight sm:text-3xl">{tool.name}</h1>
        <p className="text-sm leading-relaxed text-pretty text-muted-foreground">{tool.tagline}</p>
      </header>
      {/* Keyed: moving between tools must not carry files or a password over. */}
      {pdfTool && <ToolPage key={pdfTool.slug} slug={pdfTool.slug} />}
      {invoiceTool && <InvoiceTool key={invoiceTool.slug} slug={invoiceTool.slug} />}
    </div>
  );
}
