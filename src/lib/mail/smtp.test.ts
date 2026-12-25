import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type AddressInfo } from "node:net";
import { sendSmtp } from "./smtp";

/** Minimal SMTP server: records every line the client sends. */
async function fakeSmtp(rcptReply = "250 ok") {
  const lines: string[] = [];
  const server = createServer((socket) => {
    let buffer = "";
    let inData = false;
    socket.write("220 fake\r\n");
    socket.on("data", (chunk) => {
      buffer += chunk;
      let end: number;
      while ((end = buffer.indexOf("\r\n")) >= 0) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        lines.push(line);
        if (inData) {
          if (line === ".") {
            inData = false;
            socket.write("250 ok\r\n");
          }
        } else if (line === "DATA") {
          inData = true;
          socket.write("354 go\r\n");
        } else if (line === "QUIT") socket.end("221 bye\r\n");
        else socket.write(`${line.startsWith("RCPT") ? rcptReply : "250 ok"}\r\n`);
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { server, lines, port: (server.address() as AddressInfo).port };
}

const config = (port: number) => ({
  host: "127.0.0.1",
  port,
  secure: "none" as const,
  username: "",
  password: "",
  fromEmail: "shop@example.com",
  fromName: "Acme, Inc",
});

test("sends one sender even when the store name contains a comma", async () => {
  const smtp = await fakeSmtp();
  try {
    const res = await sendSmtp(config(smtp.port), { to: "buyer@example.com", subject: "Hi", text: "Body", html: "<p>Body</p>" });
    assert.deepEqual(res, { ok: true });
    assert.ok(smtp.lines.includes("MAIL FROM:<shop@example.com>"));
    assert.deepEqual(smtp.lines.filter((l) => l.startsWith("RCPT")), ["RCPT TO:<buyer@example.com>"]);
    assert.ok(smtp.lines.includes('From: "Acme, Inc" <shop@example.com>'));
  } finally {
    smtp.server.close();
  }
});

test("reports a refused recipient instead of throwing", async () => {
  const smtp = await fakeSmtp("550 no such user");
  try {
    const res = await sendSmtp(config(smtp.port), { to: "buyer@example.com", subject: "Hi", text: "Body" });
    assert.equal(res.ok, false);
    assert.match(res.error ?? "", /^smtp_error: /);
  } finally {
    smtp.server.close();
  }
});

test("reports an unreachable server", async () => {
  const smtp = await fakeSmtp();
  await new Promise((resolve) => smtp.server.close(resolve));
  const res = await sendSmtp(config(smtp.port), { to: "buyer@example.com", subject: "Hi", text: "Body" });
  assert.equal(res.ok, false);
});
