import { AdminSubmitButton } from "@/components/AdminSubmitButton";
import { renamePasskeyDevice } from "./actions";

export type PasskeyDevice = {
  credential_id: string;
  device_name: string | null;
  created_at: string;
  last_used_at: string | null;
};

const dateTime = new Intl.DateTimeFormat("en-AU", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Australia/Perth",
});

export function PasskeyDevices({ userId, devices }: { userId: string; devices: PasskeyDevice[] | null }) {
  if (devices === null) return <p className="text-sm text-zinc-600">Passkey details are temporarily unavailable.</p>;
  if (devices.length === 0) return <p className="text-sm text-zinc-600">No passkeys enrolled</p>;
  return (
    <details>
      <summary className="cursor-pointer text-sm font-medium">
        {devices.length} {devices.length === 1 ? "passkey" : "passkeys"} enrolled
        <span className="ml-2 break-words font-normal text-zinc-600">
          {devices.map(device => device.device_name ?? "Unnamed passkey").join(", ")}
        </span>
      </summary>
      <ul className="mt-3 grid max-w-xl gap-3">
        {devices.map(device => (
          <li key={device.credential_id} className="rounded-lg border border-zinc-200 p-3">
            <form action={renamePasskeyDevice} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="id" value={userId} />
              <input type="hidden" name="credential_id" value={device.credential_id} />
              <label className="grid min-w-0 flex-1 gap-1 text-xs font-medium">
                Device name
                <input name="device_name" defaultValue={device.device_name ?? ""} maxLength={60}
                  placeholder="Unnamed passkey" className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm" />
              </label>
              <AdminSubmitButton type="submit"
                className="rounded-md border border-zinc-300 px-3 py-2 text-xs font-semibold">
                Save name
              </AdminSubmitButton>
            </form>
            <p className="mt-2 text-xs text-zinc-600">
              Added <time dateTime={device.created_at}>{dateTime.format(new Date(device.created_at))}</time>
              {device.last_used_at ? (
                <> · Last used <time dateTime={device.last_used_at}>{dateTime.format(new Date(device.last_used_at))}</time></>
              ) : " · No sign-in recorded"}
            </p>
          </li>
        ))}
      </ul>
    </details>
  );
}
