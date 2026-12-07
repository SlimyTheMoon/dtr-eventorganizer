import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";

export default function NotFound() {
  return (
    <EmptyState title="This page isn't on the map" description="The link may be old."
      actions={<Button label="Back to the overview" variant="secondary" href="/" />} />
  );
}
