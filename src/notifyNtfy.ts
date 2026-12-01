async function sendNtfy(title: string, body: string): Promise<void> {
  const topic = import.meta.env.VITE_NTFY_TOPIC?.trim()
  if (!topic) {
    if (import.meta.env.DEV) {
      console.warn('[ntfy] Missing VITE_NTFY_TOPIC — set it in .env and restart the dev server.')
    }
    return
  }

  const url = new URL(`https://ntfy.sh/${encodeURIComponent(topic)}`)
  url.searchParams.set('title', title)

  try {
    const res = await fetch(url.toString(), {
      method: 'POST',
      body,
    })
    if (!res.ok) {
      const detail = await res.text().catch(() => '')
      if (import.meta.env.DEV) {
        console.warn('[ntfy] Server rejected notification:', res.status, detail)
      }
    }
  } catch (err) {
    if (import.meta.env.DEV) {
      console.warn('[ntfy] Failed to send notification:', err)
    }
  }
}

export async function notifyFirstButton(choice: 'Yes' | 'Let me think'): Promise<void> {
  if (choice === 'Yes') {
    await sendNtfy('First button: Yes! 💚', 'Tamara clicked "Yes" right away!')
    return
  }
  await sendNtfy(
    'First button: Let me think 😉',
    'Tamara tried to click "Let me think" first!',
  )
}

export async function notifyDateSelected(date: string): Promise<void> {
  await sendNtfy('Date day picked! 📅', `Tamara picked the date: ${date}`)
}

export async function notifyBiomeReached(stage: 2 | 3): Promise<void> {
  if (stage === 2) {
    await sendNtfy('Biome 2 reached! 🏔️', 'Tamara reached Stage 2: Alpine Cloudline!')
    return
  }
  await sendNtfy(
    'Biome 3 reached! ✨',
    'Tamara reached Stage 3: Twilight Summit (Basecamp)!',
  )
}

export async function notifyClimbCompleted(
  selectedDate: string,
  stars: number,
): Promise<void> {
  const dateText = selectedDate ? `\nDate: ${selectedDate}` : ''

  await sendNtfy(
    'Summit reached! ⛰️✨',
    `Tamara beat the climbing game (${stars} trail stars)!${dateText}`,
  )
}
