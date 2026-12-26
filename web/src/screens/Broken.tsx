import { Component, type ReactNode } from "react";

import { Button } from "@/components/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/card";
import { Door } from "@/screens/Door";

interface Props {
  /** The call knows nothing of the screen, and would go on sending. */
  onBroken: () => void;
  children: ReactNode;
}

/** Stands in for a call whose screen threw an error, which React would leave blank. */
export class Broken extends Component<Props, { broken: boolean }> {
  override state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  override componentDidCatch(): void {
    this.props.onBroken();
  }

  override render(): ReactNode {
    if (!this.state.broken) return this.props.children;
    return (
      <Door>
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Something broke</CardTitle>
            <CardDescription>
              This page has a fault. Your camera, microphone and screen are off, and you are still in the call.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button className="w-full" size="lg" onClick={() => location.reload()}>
              Back to the call
            </Button>
          </CardContent>
        </Card>
      </Door>
    );
  }
}
