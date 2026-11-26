import { useEffect, useState } from 'react'

// Por enquanto as skills ficam salvas no navegador (localStorage).
// Quando o banco de dados existir, é só trocar load/save por chamadas à API.
const STORAGE_KEY = 'nexa.skills'

const DEFAULT_SKILLS = [
  { id: 'python', name: 'Python', value: 72, showOnHome: true },
  { id: 'english', name: 'English', value: 64, showOnHome: true },
  { id: 'react', name: 'React', value: 81, showOnHome: true }
]

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return JSON.parse(raw)
  } catch {
    /* ignora */
  }
  return DEFAULT_SKILLS
}

export function useSkills() {
  const [skills, setSkills] = useState(load)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(skills))
    } catch {
      /* ignora */
    }
  }, [skills])

  function addSkill(name, value) {
    const id = `${name.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}`
    setSkills((list) => [...list, { id, name, value, showOnHome: true }])
  }

  function updateSkill(id, patch) {
    setSkills((list) => list.map((s) => (s.id === id ? { ...s, ...patch } : s)))
  }

  function removeSkill(id) {
    setSkills((list) => list.filter((s) => s.id !== id))
  }

  return { skills, addSkill, updateSkill, removeSkill }
}
