import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
export async function fixtureToken(email, purpose = "confirm", used = "") {
  if (!email.endsWith("@example.test")) throw Error("Synthetic fixtures only");
  if (process.env.GROWTH_MAIL_CONTAINER === "1") {
    return execFileSync(
      "docker",
      [
        "compose",
        "-f",
        "growth/compose.yaml",
        "exec",
        "-T",
        "app",
        "node",
        "--input-type=module",
        "-e",
        'import {fixtureToken} from "./backend/growth/fixture-mail.js";process.stdout.write(await fixtureToken(...process.argv.slice(1)))',
        email,
        purpose,
        used,
      ],
      { encoding: "utf8" },
    );
  }
  const dir = process.env.GROWTH_MAILBOX;
  for (let attempt = 0; attempt < 100; attempt++) {
    for (const file of await readdir(dir)) {
      if (!file.endsWith(".json")) continue;
      const message = JSON.parse(await readFile(join(dir, file), "utf8"));
      if (message.email === email.toLowerCase() && message.purpose === purpose && message.token !== used)
        return message.token;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw Error("Missing synthetic message");
}

// Registers through the given client and opens the account with the token from the message.
export async function openAccount(call, account) {
  await call("register", account);
  await call("confirm", { email: account.email, password: account.password, token: await fixtureToken(account.email) });
}

export async function fixtureOtp(email) {
  if (!["admin@example.test", "ads@example.test"].includes(email))
    throw Error("Seeded accounts only");
  if (process.env.GROWTH_MAIL_CONTAINER === "1") {
    return execFileSync(
      "docker",
      [
        "compose",
        "-f",
        "growth/compose.yaml",
        "exec",
        "-T",
        "app",
        "node",
        "backend/growth/demo-otp.js",
        email,
      ],
      { encoding: "utf8" },
    ).trim();
  }
  const { otp } = await import("./totp.js");
  return otp(email);
}
