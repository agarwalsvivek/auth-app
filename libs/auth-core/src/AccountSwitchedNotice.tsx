import { useSwitchedTo } from "./session";

/**
 * Shown when someone else has logged in, in another tab. The page stays visible, so
 * that unsaved text can be copied, but it can't do anything until it is reloaded.
 */
export function AccountSwitchedNotice() {
  const username = useSwitchedTo();
  if (!username) return null;

  return (
    <div className="notice" role="alert">
      <span>
        You&apos;re now logged in as <strong>{username}</strong> in another tab.
      </span>
      <button type="button" onClick={() => window.location.reload()}>
        Reload
      </button>
    </div>
  );
}
