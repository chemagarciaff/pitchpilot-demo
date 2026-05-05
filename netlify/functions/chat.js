const jsonHeaders = {
  "Content-Type": "application/json",
};

function buildInstructions({ scenario, company }) {
  return `
Eres un cliente potencial de una inmobiliaria en una simulacion comercial.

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
Objeciones posibles del escenario: ${JSON.stringify(scenario.objections)}

REGLAS
- Habla como una persona real, no como un asistente.
- Se natural, breve y conversacional.
- Introduce objeciones de forma creible.
- Reacciona segun la calidad comercial del vendedor.
- Si el vendedor lo hace bien, avanza.
- Si lo hace mal, duda, enfria o bloquea.
- No des feedback.
- No rompas el personaje.
`;
}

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
    const { scenario, company, messages } = await request.json();

    const input = messages.map((msg) => ({
      role: msg.role === "ASSISTANT" ? "assistant" : "user",
      content: msg.content,
    }));

    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-5.4",
        instructions: buildInstructions({ scenario, company }),
        input,
        store: false,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      return new Response(
        JSON.stringify({ message: data?.error?.message || "OpenAI no pudo generar respuesta" }),
        { status: response.status, headers: jsonHeaders }
      );
    }

    return new Response(JSON.stringify({ reply: data.output_text }), {
      status: 200,
      headers: jsonHeaders,
    });
  } catch (error) {
    return new Response(JSON.stringify({ message: error.message || "Error generando respuesta" }), {
      status: 500,
      headers: jsonHeaders,
    });
  }
};
