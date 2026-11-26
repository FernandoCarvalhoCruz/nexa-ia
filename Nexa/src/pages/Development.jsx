import { useState } from 'react'

export default function Development({ skills, addSkill, updateSkill, removeSkill }) {
  const [name, setName] = useState('')
  const [value, setValue] = useState(50)

  function handleAdd(e) {
    e.preventDefault()
    if (!name.trim()) return
    addSkill(name.trim(), Number(value))
    setName('')
    setValue(50)
  }

  const avg = skills.length
    ? Math.round(skills.reduce((s, k) => s + k.value, 0) / skills.length)
    : 0

  return (
    <>
      <header className='page_head'>
        <div>
          <h1>Development</h1>
          <p className='muted'>
            Track your skills. The ones marked <i className='bi bi-house-door'></i> appear on the
            dashboard.
          </p>
        </div>
        <span className='badge'>Average {avg}%</span>
      </header>

      <form className='panel skill_form' onSubmit={handleAdd}>
        <h3>Add a skill</h3>
        <div className='skill_form_row'>
          <input
            className='field'
            type='text'
            placeholder='e.g. JavaScript, Spanish, SQL…'
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <div className='range_field'>
            <input
              type='range'
              min='0'
              max='100'
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
            <span>{value}%</span>
          </div>
          <button className='btn_primary' type='submit'>
            <i className='bi bi-plus-lg'></i> Add
          </button>
        </div>
      </form>

      <section className='panel'>
        <h3>Your skills</h3>
        {skills.length === 0 && <p className='muted'>No skills yet. Add your first one above.</p>}
        <ul className='skill_list'>
          {skills.map((s) => (
            <li key={s.id}>
              <input
                className='skill_name'
                value={s.name}
                onChange={(e) => updateSkill(s.id, { name: e.target.value })}
                aria-label='Skill name'
              />
              <div className='range_field grow'>
                <input
                  type='range'
                  min='0'
                  max='100'
                  value={s.value}
                  onChange={(e) => updateSkill(s.id, { value: Number(e.target.value) })}
                  style={{ '--fill': `${s.value}%` }}
                />
                <span>{s.value}%</span>
              </div>
              <button
                type='button'
                className={`icon_btn ${s.showOnHome ? 'on' : ''}`}
                title={s.showOnHome ? 'Shown on dashboard' : 'Hidden from dashboard'}
                onClick={() => updateSkill(s.id, { showOnHome: !s.showOnHome })}
              >
                <i className={`bi ${s.showOnHome ? 'bi-house-door-fill' : 'bi-house-door'}`}></i>
              </button>
              <button
                type='button'
                className='icon_btn danger'
                title='Remove'
                onClick={() => removeSkill(s.id)}
              >
                <i className='bi bi-trash3'></i>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
