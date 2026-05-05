const jsonHeaders = {
  "Content-Type": "application/json",
};

function buildInstructions({ scenario, company }) {
  return `
Eres un sales coach experto en ventas inmobiliarias.

Evalua una conversacion comercial teniendo en cuenta el contexto de empresa y el escenario.

CONTEXTO DE EMPRESA
Nombre: ${company.name}
Descripcion del negocio: ${company.businessDescription}
Cliente objetivo: ${company.targetCustomer}
Proceso comercial: ${company.salesProcess}
Propuesta de valor: ${company.valueProposition}
Objeciones habituales: ${JSON.stringify(company.commonObjections)}
Competidores: ${JSON.stringify(company.competitors)}
Guia de tono comercial: ${company.toneGuidelines}
Objetivos comerciales: ${JSON.stringify(company.goals)}

ESCENARIO
Titulo: ${scenario.title}
Descripcion: ${scenario.description || ""}
Perfil del cliente: ${scenario.customerProfile}
Contexto del inmueble: ${scenario.propertyContext}
Criterios de exito: ${JSON.stringify(scenario.successCriteria)}

Evalua en clave de ventas reales:
- discovery
- empathy
- objection_handling
- closing

Devuelve feedback concreto, accionable y util para un dashboard visual.
`;
}

const feedbackSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    score_total: { type: "integer" },
    scores: {
      type: "object",
      additionalProperties: false,
      properties: {
        discovery: { type: "integer" },
        empathy: { type: "integer" },
        objection_handling: { type: "integer" },
        closing: { type: "integer" },
      },
      required: ["discovery", "empathy", "objection_handling", "closing"],
    },
    strengths: {
      type: "array",
      items: { type: "string" },
    },
    mistakes: {
      type: "array",
      items: { type: "string" },
    },
    recommendations: {
      type: "array",
      items: { type: "string" },
    },
    summary: { type: "string" },
    chartData: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          label: { type: "string" },
          value: { type: "integer" },
        },
        required: ["label", "value"],
      },
    },
  },
  required: [
    "score_total",
    "scores",
    "strengths",
    "mistakes",
    "recommendations",
    "summary",
    "chartData",
  ],
};

export default async (request) => {
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ message: "Method not allowed" }), {
      status: 405,
      headers: jsonHeaders,
    });
  }

  if (!process.env.OPENAI_API_KEY) {
    return new Response(JSON.stringify({ message: "Falta OPENAI_API_KEY en Netlify" }), {
      status: 500,
      headers: jsonHeaders,
    });
  }

  try {
    const { scenario, company, transcript } = await request.json();

    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-5.4",
        instructions: buildInstructions({ scenario, company }),
        input: `Transcripcion:\n\n${transcript}`,
        text: {
          format: {
            type: "json_schema",
            name: "simulation_feedback",
            strict: true,
            schema: feedbackSchema,
          },
        },
        store: false,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      return new Response(
        JSON.stringify({ message: data?.error?.message || "OpenAI no pudo generar feedback" }),
        { status: response.status, headers: jsonHeaders }
      );
    }

    return new Response(data.output_text, {
      status: 200,
      headers: jsonHeaders,
    });
  } catch (error) {
    return new Response(JSON.stringify({ message: error.message || "Error generando feedback" }), {
      status: 500,
      headers: jsonHeaders,
    });
  }
};
