import demoData from "../data/demoData.json";

const TOKEN_KEY = "token";
const STATE_KEY = "pitchpilot-demo-state";

const aiBaseUrl = import.meta.env.VITE_AI_API_URL || "";

function delay(ms = 150) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function publicUser() {
  const { password, ...user } = demoData.user;
  return user;
}

function getToken() {
  return sessionStorage.getItem(TOKEN_KEY);
}

function assertAuthenticated() {
  if (!getToken()) {
    throw new Error("Sesion no iniciada");
  }
}

function initialState() {
  return {
    simulations: [],
  };
}

function readState() {
  const stored = localStorage.getItem(STATE_KEY);

  if (!stored) {
    return initialState();
  }

  try {
    return JSON.parse(stored);
  } catch {
    return initialState();
  }
}

function writeState(state) {
  localStorage.setItem(STATE_KEY, JSON.stringify(state));
}

function getScenarioById(id) {
  return demoData.scenarios.find((scenario) => scenario.id === Number(id));
}

function hydrateSimulation(simulation) {
  const scenario = getScenarioById(simulation.scenarioId);

  return {
    ...simulation,
    scenario,
    user: {
      ...publicUser(),
      company: demoData.company,
    },
    evaluation: simulation.evaluation || null,
  };
}

function normalizeFeedback(feedback) {
  return {
    scoreTotal: feedback.score_total,
    scoreDiscovery: feedback.scores.discovery,
    scoreEmpathy: feedback.scores.empathy,
    scoreObjection: feedback.scores.objection_handling,
    scoreClosing: feedback.scores.closing,
    strengths: feedback.strengths,
    mistakes: feedback.mistakes,
    recommendations: feedback.recommendations,
    chartData: feedback.chartData,
    summary: feedback.summary,
  };
}

async function aiRequest(path, payload) {
  const response = await fetch(`${aiBaseUrl}/.netlify/functions/${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(data?.message || "No se pudo conectar con la IA");
  }

  return data;
}

export const api = {
  async login(email, password) {
    await delay();

    const validEmail = email.trim().toLowerCase() === demoData.user.email;
    const validPassword = password === demoData.user.password;

    if (!validEmail || !validPassword) {
      throw new Error("Credenciales invalidas. Usa laura@pitchpilot.demo / 1234");
    }

    const user = publicUser();
    sessionStorage.setItem(TOKEN_KEY, `demo-token-${user.id}`);

    return {
      token: getToken(),
      user,
    };
  },

  async me() {
    await delay();
    assertAuthenticated();
    return publicUser();
  },

  async getScenarios() {
    await delay();
    assertAuthenticated();
    return demoData.scenarios;
  },

  async getCompanyContext() {
    await delay();
    assertAuthenticated();
    return demoData.company;
  },

  async createSimulation(scenarioId) {
    await delay();
    assertAuthenticated();

    const scenario = getScenarioById(scenarioId);

    if (!scenario) {
      throw new Error("Escenario no encontrado");
    }

    const state = readState();
    const simulation = {
      id: Date.now(),
      userId: demoData.user.id,
      scenarioId: scenario.id,
      status: "ACTIVE",
      startedAt: new Date().toISOString(),
      endedAt: null,
      finalScore: null,
      summary: null,
      messages: [],
      evaluation: null,
    };

    state.simulations.unshift(simulation);
    writeState(state);

    return hydrateSimulation(simulation);
  },

  async getSimulation(id) {
    await delay();
    assertAuthenticated();

    const simulation = readState().simulations.find((item) => item.id === Number(id));

    if (!simulation) {
      throw new Error("Simulacion no encontrada");
    }

    return hydrateSimulation(simulation);
  },

  async sendMessage(id, content) {
    assertAuthenticated();

    const state = readState();
    const simulation = state.simulations.find((item) => item.id === Number(id));

    if (!simulation) {
      throw new Error("Simulacion no encontrada");
    }

    if (simulation.status !== "ACTIVE") {
      throw new Error("La simulacion no esta activa");
    }

    const userMessage = {
      id: Date.now(),
      role: "USER",
      content,
    };

    simulation.messages.push(userMessage);
    writeState(state);

    const scenario = getScenarioById(simulation.scenarioId);
    const { reply } = await aiRequest("chat", {
      scenario,
      company: demoData.company,
      messages: simulation.messages,
    });

    const assistantMessage = {
      id: Date.now() + 1,
      role: "ASSISTANT",
      content: reply,
    };

    simulation.messages.push(assistantMessage);
    writeState(state);

    return { reply };
  },

  async endSimulation(id) {
    assertAuthenticated();

    const state = readState();
    const simulation = state.simulations.find((item) => item.id === Number(id));

    if (!simulation) {
      throw new Error("Simulacion no encontrada");
    }

    const scenario = getScenarioById(simulation.scenarioId);
    const transcript = simulation.messages
      .map((message) => `${message.role === "USER" ? "COMERCIAL" : "CLIENTE"}: ${message.content}`)
      .join("\n");

    const feedback = await aiRequest("feedback", {
      scenario,
      company: demoData.company,
      transcript,
    });

    const evaluation = normalizeFeedback(feedback);

    simulation.status = "COMPLETED";
    simulation.endedAt = new Date().toISOString();
    simulation.finalScore = evaluation.scoreTotal;
    simulation.summary = evaluation.summary;
    simulation.evaluation = evaluation;

    writeState(state);

    return evaluation;
  },

  async getFeedback(id) {
    await delay();
    assertAuthenticated();

    const simulation = readState().simulations.find((item) => item.id === Number(id));

    if (!simulation?.evaluation) {
      throw new Error("Feedback no encontrado");
    }

    return simulation.evaluation;
  },

  async getUserHistory(userId) {
    await delay();
    assertAuthenticated();

    if (Number(userId) !== demoData.user.id) {
      throw new Error("No autorizado");
    }

    return readState().simulations.map(hydrateSimulation);
  },
};
