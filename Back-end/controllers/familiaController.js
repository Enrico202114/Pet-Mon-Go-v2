import { randomBytes } from "node:crypto";
import { prisma } from "../lib/prisma.js";

const select = { idfamilia: true, nomefamilia: true, codigofamilia: true, privada: true, datacriacao: true, membros: { include: { tutor: { select: { idtutor: true, nometutor: true } } } } };

async function membroDaFamilia(idfamilia, idtutor) {
  return prisma.familiaMembro.findUnique({ where: { idfamilia_idtutor: { idfamilia, idtutor } } });
}

export async function criarFamilia(req, res) {
  try {
    const { nomefamilia, privada = false } = req.body;
    if (typeof nomefamilia !== "string" || !nomefamilia.trim()) return res.status(400).json({ message: "Nome da família é obrigatório" });
    const familia = await prisma.familia.create({
      data: { nomefamilia: nomefamilia.trim(), privada: Boolean(privada), codigofamilia: randomBytes(5).toString("hex").toUpperCase(), membros: { create: { idtutor: req.tutorId, papel: "criador" } } },
      select
    });
    return res.status(201).json(familia);
  } catch (e) { console.error(e); return res.status(500).json({ message: "Erro ao criar família" }); }
}

export async function listarFamilias(req, res) {
  try {
    const familias = await prisma.familia.findMany({
      where: { OR: [{ privada: false }, { membros: { some: { idtutor: req.tutorId } } }] },
      select
    });
    return res.json(familias);
  } catch (e) { console.error(e); return res.status(500).json({ message: "Erro ao listar famílias" }); }
}

export async function buscarFamilia(req, res) {
  try {
    const idfamilia = Number(req.params.id);
    if (!Number.isInteger(idfamilia) || idfamilia <= 0) return res.status(400).json({ message: "ID de família inválido" });
    const familia = await prisma.familia.findUnique({ where: { idfamilia }, select });
    if (!familia) return res.status(404).json({ message: "Família não encontrada" });
    const membro = await membroDaFamilia(idfamilia, req.tutorId);
    if (familia.privada && !membro) return res.status(403).json({ message: "Você não participa desta família" });
    return res.json(familia);
  } catch (e) { console.error(e); return res.status(500).json({ message: "Erro ao buscar família" }); }
}

export async function atualizarFamilia(req, res) {
  try {
    const idfamilia = Number(req.params.id);
    const membro = await membroDaFamilia(idfamilia, req.tutorId);
    if (membro?.papel !== "criador") return res.status(403).json({ message: "Somente quem criou a família pode alterá-la" });
    const data = {};
    if (typeof req.body.nomefamilia === "string" && req.body.nomefamilia.trim()) data.nomefamilia = req.body.nomefamilia.trim();
    if (typeof req.body.privada === "boolean") data.privada = req.body.privada;
    return res.json(await prisma.familia.update({ where: { idfamilia }, data, select }));
  } catch (e) { console.error(e); return res.status(500).json({ message: "Erro ao atualizar família" }); }
}

export async function removerFamilia(req, res) {
  try {
    const idfamilia = Number(req.params.id);
    const membro = await membroDaFamilia(idfamilia, req.tutorId);
    if (membro?.papel !== "criador") return res.status(403).json({ message: "Somente quem criou a família pode removê-la" });
    await prisma.familia.delete({ where: { idfamilia } });
    return res.status(204).end();
  } catch (e) { console.error(e); return res.status(500).json({ message: "Erro ao remover família" }); }
}

export async function entrarFamilia(req, res) {
  try {
    const codigo = typeof req.body.codigofamilia === "string" ? req.body.codigofamilia.trim().toUpperCase() : "";
    if (!codigo) return res.status(400).json({ message: "Código da família é obrigatório" });
    const familia = await prisma.familia.findUnique({ where: { codigofamilia: codigo } });
    if (!familia) return res.status(404).json({ message: "Família não encontrada" });
    const existente = await membroDaFamilia(familia.idfamilia, req.tutorId);
    if (existente) return res.status(409).json({ message: "Você já participa desta família" });
    const membro = await prisma.familiaMembro.create({ data: { idfamilia: familia.idfamilia, idtutor: req.tutorId, papel: "membro" } });
    return res.status(201).json(membro);
  } catch (e) { console.error(e); return res.status(400).json({ message: "Não foi possível entrar na família" }); }
}

export async function sairFamilia(req, res) {
  try {
    const idfamilia = Number(req.params.id);
    const membro = await membroDaFamilia(idfamilia, req.tutorId);
    if (!membro || membro.papel === "criador") return res.status(403).json({ message: "Você não pode sair desta família; o criador deve excluí-la ou transferir a criação" });
    await prisma.familiaMembro.delete({ where: { idfamilia_idtutor: { idfamilia, idtutor: req.tutorId } } });
    return res.status(204).end();
  } catch (e) { console.error(e); return res.status(500).json({ message: "Erro ao sair da família" }); }
}
