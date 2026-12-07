import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { LinkProvider } from "@astryxdesign/core/Link";
import { Brand } from "../components/Shell";
import { Panel } from "../components/ui";

const MESSAGES: Record<string, string> = {
  "not-member": "That Discord account isn't on the DTR server. Join the server first, then log in again.",
  failed: "Discord didn't confirm the login. Try again.",
};

const DISCORD = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M20.3 4.4A19.6 19.6 0 0 0 15.4 3l-.6 1.3a18.2 18.2 0 0 0-5.6 0L8.6 3a19.6 19.6 0 0 0-4.9 1.4C.6 9 0 13.6.3 18.1a19.8 19.8 0 0 0 6 3l1.3-2a12.8 12.8 0 0 1-2-1l.5-.4a14.1 14.1 0 0 0 12 0l.5.4a12.8 12.8 0 0 1-2 1l1.3 2a19.7 19.7 0 0 0 6-3c.5-5.2-.8-9.7-3.6-13.7ZM8.7 15.4c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4 2.2 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4Zm6.6 0c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4 2.2 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4Z" /></svg>
);

export default function Login() {
  const reason = new URLSearchParams(window.location.search).get("login");
  return (
    <div className="grid min-h-dvh place-items-center bg-body px-4">
      <div className="w-full max-w-[440px]">
        <Panel inner="px-8 py-9">
          <Brand large />
          <p className="mt-9 text-[13px] font-medium text-accent">Freelancer Discovery</p>
          <div className="mt-2"><Heading level={1}>Bounties, payouts and events.</Heading></div>
          <p className="mt-3 text-secondary">
            Log in with the Discord account you use on the DTR server. Only your name and your server roles are read.
          </p>
          {reason && MESSAGES[reason] && <div className="mt-5"><Banner status="error" title={MESSAGES[reason]} collapsible={false} /></div>}
          {/* Login renders outside the router, so its link must be a plain anchor. */}
          <div className="mt-7"><LinkProvider component="a"><Button label="Log in with Discord" variant="primary" size="lg" width="100%" icon={DISCORD} href="/auth/login" /></LinkProvider></div>
        </Panel>
      </div>
    </div>
  );
}
