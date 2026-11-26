export default function ComingSoon({ title, icon }) {
  return (
    <>
      <header className='page_head'>
        <div>
          <h1>{title}</h1>
          <p className='muted'>This section is next on the list.</p>
        </div>
      </header>
      <section className='panel empty'>
        <i className={`bi ${icon}`}></i>
        <p className='muted'>Coming soon.</p>
      </section>
    </>
  )
}
