import { createHmac, timingSafeEqual } from "node:crypto";

const secret = process.env.JWT_SECRET;
const TOKEN_LIFETIME = 7 * 24 * 60 * 60 * 1000;

export function createToken(idtutor) {
  if (!secret) throw new Error("JWT_SECRET não configurado");
  const id = Number(idtutor);
  if (!Number.isInteger(id) || id <= 0) throw new Error("ID de tutor inválido");
  const payload = Buffer.from(JSON.stringify({ sub: id, exp: Date.now() + TOKEN_LIFETIME })).toString("base64url");
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function requireAuth(req, res, next) {
  if (!secret) return res.status(503).json({ message: "Autenticação indisponível: configure JWT_SECRET" });

  const authorization = req.headers.authorization || "";
  const match = authorization.match(/^Bearer ([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/);
  if (!match) return res.status(401).json({ message: "Token ausente ou inválido" });

  const [, payload, signature] = match;
  const expected = createHmac("sha256", secret).update(payload).digest();
  const actual = Buffer.from(signature, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return res.status(401).json({ message: "Token inválido" });
  }

  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    const idtutor = Number(data.sub);
    if (!Number.isInteger(idtutor) || idtutor <= 0 || !Number.isFinite(data.exp)) {
      return res.status(401).json({ message: "Token inválido" });
    }
    if (data.exp <= Date.now()) return res.status(401).json({ message: "Sessão expirada" });
    req.tutorId = idtutor;
    return next();
  } catch {
    return res.status(401).json({ message: "Token inválido" });
  }
}
