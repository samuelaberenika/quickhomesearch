import { signIn } from "./actions";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function Gate({ wrong }: { wrong: boolean }) {
  return (
    <main className="gate">
      <Card className="gate-card">
        <CardTitle>Quick Home Search</CardTitle>
        <CardDescription>Enter the passcode to search.</CardDescription>
        {wrong && <p className="gate-error">That passcode is not right.</p>}
        <form action={signIn}>
          <Label className="sr-only" htmlFor="passcode">
            Passcode
          </Label>
          <Input
            id="passcode"
            name="passcode"
            type="password"
            placeholder="Passcode"
            autoComplete="current-password"
            required
            autoFocus
          />
          <Button className="btn" type="submit">
            Enter
          </Button>
        </form>
      </Card>
    </main>
  );
}
