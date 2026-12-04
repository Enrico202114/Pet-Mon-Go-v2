import { prisma } from "../lib/prisma.js";

const resources = {
  pets: { model: "pet", id: "idpet", fields: ["nomepet", "especiespet", "racapet", "sexopet", "datanascpet", "pesopet"] },
  vacinas: { model: "vacina", id: "idvacina", fields: ["idpet", "nomevacina", "lotevacina", "dataaplicacao", "proximadose", "observacao"] },
  medicacoes: { model: "medicacao", id: "idmedicacao", fields: ["idpet", "nomemedicacao", "dosagemmedicamento", "frequenciamedicamento", "tipofrequencia", "datainicio", "datafim", "observacao"] },
  passeios: { model: "passeio", id: "idpasseio", fields: ["idpet", "datahora", "duracaoMinutos", "local", "observacao"] },
  alimentacoes: { model: "alimentacao", id: "idalimentacao", fields: ["idpet", "tipoalimentacao", "quantidadealimentacao", "unidadequantidade", "observacao"] },
};
const numericFields = ["idpet", "frequenciamedicamento", "duracaoMinutos", "quantidadealimentacao"];
const dateFields = ["datanascpet", "dataaplicacao", "proximadose", "datainicio", "datafim", "datahora"];
const clean = (config, input) => Object.fromEntries(config.fields.filter((key) => input[key] !== undefined).map((key) => [key, numericFields.includes(key) ? Number(input[key]) : dateFields.includes(key) && input[key] ? new Date(input[key]) : input[key]]));
const error = (res, err) => { console.error(err); return res.status(500).json({ message: "Erro ao acessar os dados" }); };

async function petDoTutor(idpet, idtutor) {
  if (!Number.isInteger(idpet) || idpet <= 0) return false;
  return Boolean(await prisma.pet.findFirst({ where: { idpet, idtutor }, select: { idpet: true } }));
}
async function itemDoTutor(model, config, id, idtutor) {
  const item = await model.findUnique({ where: { [config.id]: id } });
  if (!item) return { item: null, autorizado: false };
  const autorizado = config.model === "pet" ? item.idtutor === idtutor : await petDoTutor(item.idpet, idtutor);
  return { item, autorizado };
}

export function handlers(resource) {
  const config = resources[resource];
  const model = prisma[config.model];
  return {
    list: async (req, res) => {
      try {
        const where = resource === "pets"
          ? { idtutor: req.tutorId }
          : req.query.idpet
            ? { idpet: Number(req.query.idpet), pet: { is: { idtutor: req.tutorId } } }
            : { pet: { is: { idtutor: req.tutorId } } };
        if (req.query.idpet && !(await petDoTutor(Number(req.query.idpet), req.tutorId))) return res.status(404).json({ message: "Pet não encontrado" });
        return res.json(await model.findMany({ where, orderBy: { [config.id]: "desc" } }));
      } catch (e) { return error(res, e); }
    },
    get: async (req, res) => {
      try {
        const id = Number(req.params.id);
        const { item, autorizado } = await itemDoTutor(model, config, id, req.tutorId);
        if (!item) return res.status(404).json({ message: "Registro não encontrado" });
        if (!autorizado) return res.status(403).json({ message: "Você não tem acesso a este registro" });
        return res.json(item);
      } catch (e) { return error(res, e); }
    },
    create: async (req, res) => {
      try {
        const data = clean(config, req.body);
        if (resource === "pets") {
          if (!data.nomepet || !data.especiespet) return res.status(400).json({ message: "Nome e espécie são obrigatórios" });
          data.idtutor = req.tutorId;
        } else {
          if (!data.idpet) return res.status(400).json({ message: "Pet é obrigatório" });
          if (!(await petDoTutor(data.idpet, req.tutorId))) return res.status(404).json({ message: "Pet não encontrado" });
        }
        return res.status(201).json(await model.create({ data }));
      } catch (e) { return error(res, e); }
    },
    update: async (req, res) => {
      try {
        const id = Number(req.params.id);
        const { item, autorizado } = await itemDoTutor(model, config, id, req.tutorId);
        if (!item) return res.status(404).json({ message: "Registro não encontrado" });
        if (!autorizado) return res.status(403).json({ message: "Você não tem acesso a este registro" });
        const data = clean(config, req.body);
        if (resource !== "pets" && data.idpet !== undefined && !(await petDoTutor(data.idpet, req.tutorId))) return res.status(404).json({ message: "Pet não encontrado" });
        if (resource === "pets") delete data.idtutor;
        return res.json(await model.update({ where: { [config.id]: id }, data }));
      } catch (e) { return error(res, e); }
    },
    remove: async (req, res) => {
      try {
        const id = Number(req.params.id);
        const { item, autorizado } = await itemDoTutor(model, config, id, req.tutorId);
        if (!item) return res.status(404).json({ message: "Registro não encontrado" });
        if (!autorizado) return res.status(403).json({ message: "Você não tem acesso a este registro" });
        await model.delete({ where: { [config.id]: id } });
        return res.status(204).end();
      } catch (e) { return error(res, e); }
    },
  };
}
