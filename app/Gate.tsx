import { signIn } from "./actions";

export default function Gate({ wrong }: { wrong: boolean }) {
  return (
    <main className="gate">
      <div className="gate-card">
        <h1>Quick Home Search</h1>
        <p>Enter the passcode to search.</p>
        {wrong && <p className="gate-error">That passcode is not right.</p>}
        <form action={signIn}>
          <label className="sr-only" htmlFor="passcode">
            Passcode
          </label>
          <input
            id="passcode"
            name="passcode"
            type="password"
            placeholder="Passcode"
            autoComplete="current-password"
            required
            autoFocus
          />
          <button className="btn" type="submit">
            Enter
          </button>
        </form>
      </div>
    </main>
  );
}
