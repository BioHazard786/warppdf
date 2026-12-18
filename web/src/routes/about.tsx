import { IconExternalLink } from "@tabler/icons-react";
import { createFileRoute } from "@tanstack/react-router";

import { GithubIcon, REPO_URL } from "@/components/github-link";
import { Logo } from "@/components/logo";
import { Section } from "@/components/section";

const GITHUB = "https://github.com/BioHazard786";

const link = "inline-flex items-center gap-1 underline underline-offset-4 hover:text-foreground";

export const Route = createFileRoute("/about")({
  head: () => ({ meta: [{ title: "About · Warppdf" }] }),
  component: About,
});

function About() {
  return (
    <>
      <section className="flex flex-col gap-5">
        <Logo />
        <div className="flex flex-col gap-2">
          <h1 className="font-serif text-2xl tracking-tight text-balance sm:text-3xl">
            PDF tools that never see your PDFs.
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-pretty text-muted-foreground">
            Every tool runs inside your browser tab, so there is no server to trust and nothing to
            sign up for. You can host it yourself. Nothing is kept unless you turn on History, and
            even then your files stay in this browser.
          </p>
        </div>
      </section>
      <Section title="The Warp family">
        <p className="text-sm leading-relaxed text-muted-foreground">
          WarpPDF is part of Warp, a family of small open-source tools. See them all at{" "}
          <a
            href="https://warplabs.info"
            target="_blank"
            rel="noopener noreferrer"
            className={link}
          >
            warplabs.info <IconExternalLink className="size-3.5" />
          </a>
          , or read the{" "}
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className={link}>
            <GithubIcon className="size-3.5" /> WarpPDF source
          </a>
          .
        </p>
      </Section>
      <Section title="The developer">
        <p className="text-sm leading-relaxed text-muted-foreground">
          Built and maintained by Mohd Zaid (
          <a className={link} href={GITHUB} rel="noopener noreferrer" target="_blank">
            @BioHazard786
          </a>
          ). Everything here is open source: bug reports, ideas and pull requests are welcome.
        </p>
      </Section>
    </>
  );
}
