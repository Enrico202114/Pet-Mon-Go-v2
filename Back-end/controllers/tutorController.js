import { prisma } from "../lib/prisma.js";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { createToken } from "../middleware/auth.js";

const HASH_PREFIX = "scrypt:";
function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const digest = scryptSync(password, salt, 64).toString("hex");
  return `${HASH_PREFIX}${salt}:${digest}`;
}
function verifyPassword(password, stored) {
  if (typeof password !== "string" || typeof stored !== "string") return false;
  if (!stored.startsWith(HASH_PREFIX)) return stored === password;
  const [, salt, digest] = stored.split(":");
  if (!salt || !digest) return false;
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(digest, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}
const publicTutor = { idtutor: true, nometutor: true, emailtutor: true };

async function listarTutores(req, res) {
  try {
    const tutor = await prisma.tutor.findUnique({ where: { idtutor: req.tutorId }, select: publicTutor });
    if (!tutor) return res.status(404).json({ message: "Tutor não encontrado" });
    return res.json([tutor]);
  } catch (erro) {
    console.error(erro);
    return res.status(500).json({ message: "Erro ao listar tutor" });
  }
}

async function buscarTutor(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id !== req.tutorId) return res.status(403).json({ message: "Você só pode acessar seu próprio perfil" });
  try {
    const tutor = await prisma.tutor.findUnique({ where: { idtutor: req.tutorId }, select: publicTutor });
    if (!tutor) return res.status(404).json({ message: "Tutor não encontrado" });
    return res.json(tutor);
  } catch (erro) {
    console.error(erro);
    return res.status(500).json({ message: "Erro ao buscar tutor" });
  }
}

async function criarTutor(req, res) {
  try {
    const { nometutor, emailtutor, senhatutor } = req.body;
    if (typeof nometutor !== "string" || !nometutor.trim() || typeof emailtutor !== "string" || !emailtutor.trim() || typeof senhatutor !== "string" || senhatutor.length < 8) {
      return res.status(400).json({ message: "Informe nome, e-mail e senha com pelo menos 8 caracteres" });
    }
    const novoTutor = await prisma.tutor.create({
      data: { nometutor: nometutor.trim(), emailtutor: emailtutor.trim().toLowerCase(), senhatutor: hashPassword(senhatutor) },
      select: publicTutor
    });
    return res.status(201).json(novoTutor);
  } catch (erro) {
    if (erro?.code === "P2002") return res.status(409).json({ message: "Este e-mail já está cadastrado" });
    console.error(erro);
    return res.status(500).json({ message: "Erro ao criar tutor" });
  }
}

async function atualizarTutor(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id !== req.tutorId) return res.status(403).json({ message: "Você só pode alterar seu próprio perfil" });
  try {
    const { nometutor, emailtutor, senhatutor, senhaAtual } = req.body;
    const tutor = await prisma.tutor.findUnique({ where: { idtutor: req.tutorId } });
    if (!tutor) return res.status(404).json({ message: "Tutor não encontrado" });
    if (senhatutor && !verifyPassword(senhaAtual, tutor.senhatutor)) return res.status(401).json({ message: "A senha atual está incorreta" });
    const data = {};
    if (nometutor !== undefined) {
      if (typeof nometutor !== "string" || !nometutor.trim()) return res.status(400).json({ message: "Nome inválido" });
      data.nometutor = nometutor.trim();
    }
    if (emailtutor !== undefined) {
      if (typeof emailtutor !== "string" || !emailtutor.trim()) return res.status(400).json({ message: "E-mail inválido" });
      data.emailtutor = emailtutor.trim().toLowerCase();
    }
    if (senhatutor) {
      if (typeof senhatutor !== "string" || senhatutor.length < 8) return res.status(400).json({ message: "A nova senha deve ter pelo menos 8 caracteres" });
      data.senhatutor = hashPassword(senhatutor);
    }
    const atualizado = await prisma.tutor.update({ where: { idtutor: req.tutorId }, data, select: publicTutor });
    return res.json(atualizado);
  } catch (erro) {
    if (erro?.code === "P2002") return res.status(409).json({ message: "Este e-mail já está cadastrado" });
    console.error(erro);
    return res.status(500).json({ message: "Erro ao atualizar tutor" });
  }
}

async function removerTutor(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id !== req.tutorId) return res.status(403).json({ message: "Você só pode remover sua própria conta" });
  try {
    const removido = await prisma.tutor.delete({ where: { idtutor: req.tutorId } });
    return res.json({ message: "Tutor removido com sucesso", tutor: { idtutor: removido.idtutor, nometutor: removido.nometutor, emailtutor: removido.emailtutor } });
  } catch (erro) {
    if (erro?.code === "P2025") return res.status(404).json({ message: "Tutor não encontrado" });
    console.error(erro);
    return res.status(500).json({ message: "Erro ao remover tutor" });
  }
}

async function loginTutor(req, res) {
  try {
    const email = typeof req.body.emailtutor === "string" ? req.body.emailtutor.trim().toLowerCase() : "";
    const senha = req.body.senhatutor;
    if (!email || typeof senha !== "string") return res.status(400).json({ message: "E-mail e senha são obrigatórios" });
    const tutor = await prisma.tutor.findUnique({ where: { emailtutor: email } });
    if (!tutor || !verifyPassword(senha, tutor.senhatutor)) return res.status(401).json({ message: "E-mail ou senha incorretos" });
    if (!tutor.senhatutor.startsWith(HASH_PREFIX)) {
      await prisma.tutor.update({ where: { idtutor: tutor.idtutor }, data: { senhatutor: hashPassword(senha) } });
    }
    return res.json({
      message: "Login realizado com sucesso",
      token: createToken(tutor.idtutor),
      tutor: { idtutor: tutor.idtutor, nometutor: tutor.nometutor, emailtutor: tutor.emailtutor }
    });
  } catch (erro) {
    console.error(erro);
    return res.status(500).json({ message: "Erro ao realizar login" });
  }
}

export { listarTutores, buscarTutor, criarTutor, atualizarTutor, removerTutor, loginTutor };
