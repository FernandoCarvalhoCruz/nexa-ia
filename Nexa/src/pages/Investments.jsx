import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts'
import { BASE, CurrencySwitcher, useCurrency } from '../hooks/useCurrency'
import { usePortfolio } from '../hooks/usePortfolio'

function SyncBar({ sheet, period }) {
  const time = sheet.syncedAt
    ? new Date(sheet.syncedAt).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      })
    : null
  const label = {
    syncing: 'Sincronizando com a planilha…',
    synced: `Sincronizado com a planilha · ${time}`,
    cached: `Última sincronização · ${time}`,
    disconnected: 'Dados de exemplo · conecte o Google para sincronizar',
    'needs-permission': 'Falta autorizar o acesso às planilhas',
    'not-configured': 'Google não configurado',
    error: sheet.error
  }[sheet.status]
  const action = {
    synced: 'Atualizar',
    cached: 'Reconectar e atualizar',
    disconnected: 'Conectar Google',
    'needs-permission': 'Autorizar planilhas',
    error: 'Tentar de novo'
  }[sheet.status]

  return (
    <div className={`sync_bar ${sheet.status}`}>
      <i
        className={`bi ${
          sheet.status === 'syncing'
            ? 'bi-arrow-repeat spin'
            : sheet.status === 'synced'
              ? 'bi-cloud-check'
              : sheet.status === 'error'
                ? 'bi-exclamation-triangle'
                : 'bi-cloud'
        }`}
      ></i>
      <span>
        {sheet.sheetUrl ? (
          <a href={sheet.sheetUrl} target='_blank' rel='noreferrer'>
            Planilha “Investimentos”
          </a>
        ) : 'Investimentos'}{' '}
        · {String(period.month).padStart(2, '0')}/{period.year} — {label}
      </span>
      {action && (
        <button className='link_btn' onClick={sheet.refresh}>
          {action}
        </button>
      )}
    </div>
  )
}

const axis = { stroke: '#5d6679', fontSize: 12, tickLine: false, axisLine: false }
const grid = { stroke: '#161e2d', vertical: false }
const tooltip = {
  contentStyle: {
    background: '#0f1623',
    border: '1px solid #1f2a3e',
    borderRadius: 10,
    fontSize: 13
  },
  labelStyle: { color: '#c3c8d6' },
  itemStyle: { color: '#f1f4fb' },
  cursor: { fill: 'rgba(59,111,245,0.06)' }
}

const qty = (h) =>
  h.unit === 'BTC'
    ? `${h.balance.toLocaleString('pt-BR', { maximumFractionDigits: 8 })} BTC`
    : `${h.balance.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${h.unit}`

export default function Investments() {
  const { inReais, rateDate, live, format: formatMoney, formatShort: shortMoney } = useCurrency()
  const p = usePortfolio()
  const reais = (v, opts) => v.toLocaleString('pt-BR', { style: 'currency', currency: BASE, ...opts })
  const biggest = p.rows[0]
  const signed = (v) => `${v >= 0 ? '+' : '−'}${formatMoney(Math.abs(v))}`
  const pct = (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%`
  const tone = (v) => (v > 0 ? 'gain' : v < 0 ? 'loss' : '')
  const showCost = Boolean(p.result)

  return (
    <>
      <header className='page_head'>
        <div>
          <h1>Investments</h1>
          <p className='muted'>Your portfolio at a glance.</p>
          <div className='rate_note'>
            {Object.entries(inReais).map(([code, value]) => (
              <span className='rate_chip' key={code}>
                1 {code} = <strong>{reais(value)}</strong>
              </span>
            ))}
            <span className='rate_chip'>
              1 BTC = <strong>{reais(p.btcPrice, { maximumFractionDigits: 0 })}</strong>
            </span>
            <span className='muted small'>
              {live && rateDate
                ? `Cotação do dia · ${new Date(`${rateDate}T12:00:00`).toLocaleDateString('pt-BR')}`
                : 'Cotação aproximada (offline)'}
            </span>
          </div>
        </div>
        <div className='page_actions'>
          <CurrencySwitcher />
        </div>
      </header>

      <SyncBar sheet={p.sheet} period={p.period} />

      {p.unpriced.length > 0 && (
        <p className='error_text'>
          Sem cotação para: {[...new Set(p.unpriced)].join(', ')} — esses ativos aparecem com valor 0.
        </p>
      )}

      <section className='stats'>
        <div className='stat'>
          <p className='muted'>Total balance</p>
          <p className='big'>{formatMoney(p.total)}</p>
        </div>
        <div className='stat'>
          <p className='muted'>Result (gain / loss)</p>
          {p.result ? (
            <>
              <p className={`big ${tone(p.result.gain)}`}>
                {signed(p.result.gain)} <small>{pct(p.result.pct)}</small>
              </p>
              <p className='muted small stat_note'>
                Invested {formatMoney(p.result.invested)}
                {p.result.count < p.result.of && ` · ${p.result.count} of ${p.result.of} assets`}
              </p>
            </>
          ) : (
            <p className='muted small stat_note'>
              {p.histLoading
                ? 'Loading historical prices…'
                : 'Fill “Valor da operação”, “Data da operação” or “Preço médio” in the sheet to see it.'}
            </p>
          )}
        </div>
        <div className='stat'>
          <p className='muted'>Added this month</p>
          <p className='big'>{formatMoney(p.addedThisMonth)}</p>
          <p className='muted small stat_note'>Purchases dated in the current month</p>
        </div>
        <div className='stat'>
          <p className='muted'>Contributions ({p.period.year})</p>
          <p className='big'>{formatMoney(p.contributions)}</p>
        </div>
        <div className='stat'>
          <p className='muted'>Largest position</p>
          <p className='big'>
            {biggest.short}{' '}
            <small className='muted'>{((biggest.valueBRL / p.total) * 100).toFixed(0)}%</small>
          </p>
        </div>
      </section>

      <section className='chart_grid'>
        <article className='panel chart_wide'>
          <h3>Portfolio evolution</h3>
          <p className='muted'>
            Last 12 months · months without a record repeat the closest one · today’s prices
          </p>
          <div className='chart_box'>
            <ResponsiveContainer width='100%' height='100%'>
              <AreaChart data={p.evolution} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id='evoFill' x1='0' y1='0' x2='0' y2='1'>
                    <stop offset='0%' stopColor='#3b82f6' stopOpacity={0.35} />
                    <stop offset='100%' stopColor='#3b82f6' stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid {...grid} />
                <XAxis dataKey='month' {...axis} />
                <YAxis
                  {...axis}
                  width={84}
                  tickFormatter={shortMoney}
                  domain={[0, (max) => max * 1.25]}
                />
                <Tooltip {...tooltip} formatter={(v) => [formatMoney(v), 'Balance']} />
                <Area
                  type='monotone'
                  dataKey='value'
                  stroke='#3b82f6'
                  strokeWidth={2.5}
                  fill='url(#evoFill)'
                  activeDot={{ r: 5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className='panel'>
          <h3>Allocation</h3>
          <p className='muted'>By category</p>
          <div className='chart_box'>
            <ResponsiveContainer width='100%' height='100%'>
              <PieChart>
                <Pie
                  data={p.byCategory}
                  dataKey='value'
                  nameKey='name'
                  innerRadius='55%'
                  outerRadius='80%'
                  paddingAngle={3}
                  stroke='none'
                >
                  {p.byCategory.map((a) => (
                    <Cell key={a.name} fill={a.color} />
                  ))}
                </Pie>
                <Tooltip
                  {...tooltip}
                  formatter={(v, name) => [
                    `${formatMoney(v)} (${((v / p.total) * 100).toFixed(1)}%)`,
                    name
                  ]}
                />
                <Legend
                  iconType='circle'
                  iconSize={8}
                  wrapperStyle={{ fontSize: 12, color: '#c3c8d6' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </article>

        {p.contributions !== 0 && (
          <article className='panel chart_wide'>
            <h3>Monthly contributions</h3>
            <p className='muted'>From the “Aportes” tab · {p.period.year}</p>
            <div className='chart_box'>
              <ResponsiveContainer width='100%' height='100%'>
                <BarChart
                  data={p.monthlyContributions}
                  margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                >
                  <CartesianGrid {...grid} />
                  <XAxis dataKey='month' {...axis} />
                  <YAxis {...axis} width={84} tickFormatter={shortMoney} />
                  <Tooltip {...tooltip} formatter={(v) => [formatMoney(v), 'Contribution']} />
                  <Bar dataKey='value' radius={[6, 6, 0, 0]}>
                    {p.monthlyContributions.map((m) => (
                      <Cell key={m.month} fill={m.value >= 0 ? '#3b6ff5' : '#ef4444'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </article>
        )}

        <article className='panel'>
          <h3>Balance by asset</h3>
          <p className='muted'>Current value of each position</p>
          <div className='chart_box'>
            <ResponsiveContainer width='100%' height='100%'>
              <BarChart data={p.byAsset} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid {...grid} />
                <XAxis dataKey='name' {...axis} interval={0} fontSize={11} />
                <YAxis {...axis} width={84} tickFormatter={shortMoney} />
                <Tooltip
                  {...tooltip}
                  labelFormatter={(_, items) => items?.[0]?.payload?.full}
                  formatter={(v) => [formatMoney(v), 'Balance']}
                />
                <Bar dataKey='value' radius={[6, 6, 0, 0]}>
                  {p.byAsset.map((a) => (
                    <Cell key={a.name} fill={a.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        {showCost && (
          <article className='panel chart_wide'>
            <h3>Invested vs. current value</h3>
            <p className='muted'>What you paid (in R$) against what it is worth today</p>
            <div className='chart_box'>
              <ResponsiveContainer width='100%' height='100%'>
                <BarChart
                  data={p.investedVsCurrent}
                  margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                  barGap={4}
                >
                  <CartesianGrid {...grid} />
                  <XAxis dataKey='name' {...axis} interval={0} fontSize={11} />
                  <YAxis {...axis} width={84} tickFormatter={shortMoney} />
                  <Tooltip
                    {...tooltip}
                    labelFormatter={(_, items) => items?.[0]?.payload?.full}
                    formatter={(v, name) => [formatMoney(v), name]}
                  />
                  <Legend
                    iconType='circle'
                    iconSize={8}
                    wrapperStyle={{ fontSize: 12, color: '#c3c8d6' }}
                  />
                  <Bar dataKey='invested' name='Invested' fill='#475569' radius={[6, 6, 0, 0]} />
                  <Bar dataKey='current' name='Current' radius={[6, 6, 0, 0]} fill='#22c55e'>
                    {p.investedVsCurrent.map((a) => (
                      <Cell key={a.full} fill={a.current >= a.invested ? '#22c55e' : '#ef4444'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </article>
        )}

        <article className='panel chart_wide'>
          <h3>Holdings</h3>
          <p className='muted'>
            From the “Patrimônio inicial” tab · lots of the same asset are added together
          </p>
          <div className='table_wrap'>
            <table className='holdings'>
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Category</th>
                  <th className='num'>Quantity</th>
                  <th className='num'>Price (R$)</th>
                  {showCost && <th className='num'>Invested</th>}
                  <th className='num'>Value</th>
                  {showCost && <th className='num'>Result</th>}
                  <th className='num'>%</th>
                </tr>
              </thead>
              <tbody>
                {p.rows.map((h) => (
                  <tr key={`${h.asset}-${h.unit}`}>
                    <td>{h.asset}</td>
                    <td>
                      <span className='cat_dot' style={{ background: h.color }}></span>
                      {h.category}
                    </td>
                    <td className='num'>{qty(h)}</td>
                    <td className='num muted'>
                      {h.unit === 'BRL'
                        ? '—'
                        : h.priced
                          ? reais(h.price, { maximumFractionDigits: h.unit === 'BTC' ? 0 : 2 })
                          : '?'}
                    </td>
                    {showCost && (
                      <td className='num muted'>
                        {h.hasCost ? formatMoney(h.cost) : '—'}
                        {h.partialCost && (
                          <span title='Some lots of this asset have no cost info' className='warn_mark'>
                            {' '}*
                          </span>
                        )}
                      </td>
                    )}
                    <td className='num'>{formatMoney(h.valueBRL)}</td>
                    {showCost && (
                      <td className={`num ${h.hasCost ? tone(h.gain) : 'muted'}`}>
                        {h.hasCost ? (
                          <>
                            {signed(h.gain)} <small>{pct(h.gainPct)}</small>
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                    )}
                    <td className='num muted'>{((h.valueBRL / p.total) * 100).toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={4}>Total</td>
                  {showCost && <td className='num muted'>{formatMoney(p.result.invested)}</td>}
                  <td className='num'>{formatMoney(p.total)}</td>
                  {showCost && (
                    <td className={`num ${tone(p.result.gain)}`}>
                      {signed(p.result.gain)} <small>{pct(p.result.pct)}</small>
                    </td>
                  )}
                  <td className='num muted'>100%</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </article>

        {(p.operations.length > 0 || p.lots.some((l) => l.costMethod === 'avg')) && (
          <article className='panel chart_wide'>
            <h3>Purchases</h3>
            <p className='muted'>
              Each dated operation and stock position compared with today · market price of the day
              from CoinGecko (BTC) and the European Central Bank (USD)
            </p>
            <div className='table_wrap'>
              <table className='holdings'>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Asset</th>
                    <th>Operation</th>
                    <th className='num'>Quantity</th>
                    <th className='num'>Paid</th>
                    <th className='num'>Price then (R$)</th>
                    <th className='num'>Price today (R$)</th>
                    <th className='num'>Value today</th>
                    <th className='num'>Result</th>
                  </tr>
                </thead>
                <tbody>
                  {[...p.operations, ...p.lots.filter((l) => l.costMethod === 'avg')].map((l, i) => {
                    const unitDigits = l.unit === 'BTC' ? 0 : 2
                    // Preço "na época": o que foi pago por unidade (se houver),
                    // senão o preço de mercado do dia; ações usam preço médio.
                    const then =
                      l.costMethod === 'avg'
                        ? l.avgPrice
                        : l.paidUnit ?? l.marketThen
                    const today = l.costMethod === 'avg' ? l.quote : l.price
                    return (
                      <tr key={`${l.asset}-${l.opDate || 'avg'}-${i}`}>
                        <td className='muted'>
                          {l.opDate
                            ? new Date(`${l.opDate}T12:00:00`).toLocaleDateString('pt-BR')
                            : '—'}
                        </td>
                        <td>
                          <span className='cat_dot' style={{ background: l.color }}></span>
                          {l.asset}
                        </td>
                        <td className='muted'>{l.operation || 'Preço médio'}</td>
                        <td className='num'>
                          {l.costMethod === 'avg'
                            ? '—'
                            : qty({ ...l, balance: l.origQty > 0 ? l.origQty : l.balance })}
                        </td>
                        <td className='num'>{l.hasCost ? formatMoney(l.cost) : '…'}</td>
                        <td className='num muted'>
                          {then != null ? reais(then, { maximumFractionDigits: unitDigits }) : '…'}
                          {l.paidUnit != null && l.marketThen != null && l.costMethod !== 'avg' && (
                            <span
                              className='sub'
                              title='Market price on the operation date'
                            >
                              mkt {reais(l.marketThen, { maximumFractionDigits: unitDigits })}
                            </span>
                          )}
                        </td>
                        <td className='num muted'>
                          {today != null ? reais(today, { maximumFractionDigits: unitDigits }) : '—'}
                        </td>
                        <td className='num'>{formatMoney(l.valueBRL)}</td>
                        <td className={`num ${l.hasCost ? tone(l.gain) : 'muted'}`}>
                          {l.hasCost ? (
                            <>
                              {signed(l.gain)} <small>{pct(l.gainPct)}</small>
                            </>
                          ) : (
                            '…'
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </article>
        )}
      </section>
    </>
  )
}
