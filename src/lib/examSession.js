export function createExamSession(exam, config, now = Date.now(), random = Math.random) {
  const questions = [...exam.questions]
  if (config.shuffle) {
    for (let index = questions.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(random() * (index + 1))
      ;[questions[index], questions[swapIndex]] = [questions[swapIndex], questions[index]]
    }
  }

  return {
    exam: { id: exam.id, name: exam.name },
    config,
    questions: questions.slice(0, config.totalQuestions),
    startedAt: new Date(now).toISOString(),
    endsAt: new Date(now + config.timeLimit * 60_000).toISOString(),
    currentIndex: 0,
    answers: {},
    flagged: [],
    violations: { tabSwitches: 0, fullscreenExits: 0 },
  }
}

export function remainingSeconds(endsAt, now = Date.now()) {
  const remaining = Date.parse(endsAt) - now
  return Number.isFinite(remaining) ? Math.max(0, Math.ceil(remaining / 1000)) : 0
}
