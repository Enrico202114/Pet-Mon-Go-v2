import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";

process.env.JWT_SECRET ??= "pet-mon-go-test-secret-change-me";
const { createToken, requireAuth } = await import("../middleware/auth.js");

function executar(token) {
  const req = { headers: token ? { authorization: `Bearer ${token}` } : {}, tutorId: null };
  const res = {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  let nextChamado = false;
  requireAuth(req, res, () => { nextChamado = true; });
  return { req, res, nextChamado };
}

test("recusa requisição sem token", () => {
  const { res, nextChamado } = executar(null);
  assert.equal(res.statusCode, 401);
  assert.equal(nextChamado, false);
});

test("aceita token válido e identifica o tutor", () => {
  const { req, res, nextChamado } = executar(createToken(42));
  assert.equal(res.statusCode, 200);
  assert.equal(req.tutorId, 42);
  assert.equal(nextChamado, true);
});

test("recusa token com assinatura adulterada", () => {
  const [payload, assinatura] = createToken(42).split(".");
  const primeiro = assinatura[0] === "a" ? "b" : "a";
  const adulterado = `${payload}.${primeiro}${assinatura.slice(1)}`;
  const { res, nextChamado } = executar(adulterado);
  assert.equal(res.statusCode, 401);
  assert.equal(nextChamado, false);
});

test("recusa token expirado", () => {
  const payload = Buffer.from(JSON.stringify({ sub: 42, exp: Date.now() - 1000 })).toString("base64url");
  const assinatura = createHmac("sha256", process.env.JWT_SECRET).update(payload).digest("base64url");
  const { res, nextChamado } = executar(`${payload}.${assinatura}`);
  assert.equal(res.statusCode, 401);
  assert.equal(nextChamado, false);
});
