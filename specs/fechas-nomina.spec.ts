import { bogotaEnDias, hoyBogota } from '@/lib/fechas'
import {
  calcularPagoDia, esDomingoOFestivo, festivosDelAño, horasPagarPorFecha, nombreFestivo, turnoEnFecha,
} from '@/lib/festivos-colombia'
import { diaSemana } from '@/lib/turnos'
import { calcularPeriodo, diasEntre, leerPeriodo, moverFecha, periodoAnterior, variacion } from '@/lib/periodos'
import { armarCartera, diasVencido, tramoDe } from '@/lib/cartera'
import { bonoEquipoDelDia, bonosIndividualesDelDia, leerBonos, topeAlcanzado, validarTopes } from '@/lib/bonos-ventas'

describe('Fechas de Bogotá', () => {
  beforeEach(() => jasmine.clock().install())
  afterEach(() => jasmine.clock().uninstall())

  it('a las 10 p. m. de Bogotá sigue siendo hoy, aunque en UTC ya sea mañana', () => {
    jasmine.clock().mockDate(new Date('2026-12-18T03:00:00Z'))
    expect(hoyBogota()).toBe('2026-12-17')
    expect(bogotaEnDias(1)).toBe('2026-12-18')
    expect(bogotaEnDias(-17)).toBe('2026-11-30')
  })

  it('a las 7 a. m. de Bogotá es el mismo día', () => {
    jasmine.clock().mockDate(new Date('2026-12-17T12:00:00Z'))
    expect(hoyBogota()).toBe('2026-12-17')
  })
})

describe('Festivos de Colombia (Ley Emiliani) y jornada', () => {
  it('los 18 festivos de 2026', () => {
    expect([...festivosDelAño(2026).keys()].sort()).toEqual([
      '2026-01-01', '2026-01-12', '2026-03-23', '2026-04-02', '2026-04-03', '2026-05-01', '2026-05-18', '2026-06-08',
      '2026-06-15', '2026-06-29', '2026-07-20', '2026-08-07', '2026-08-17', '2026-10-12', '2026-11-02', '2026-11-16',
      '2026-12-08', '2026-12-25',
    ])
  })

  it('los 18 festivos de 2027 (Pascua el 28 de marzo)', () => {
    expect([...festivosDelAño(2027).keys()].sort()).toEqual([
      '2027-01-01', '2027-01-11', '2027-03-22', '2027-03-25', '2027-03-26', '2027-05-01', '2027-05-10', '2027-05-31',
      '2027-06-07', '2027-07-05', '2027-07-20', '2027-08-07', '2027-08-16', '2027-10-18', '2027-11-01', '2027-11-15',
      '2027-12-08', '2027-12-25',
    ])
  })

  it('nombra el festivo y lo reconoce', () => {
    expect(nombreFestivo('2026-12-08')).toBe('Inmaculada Concepción')
    expect(nombreFestivo('2026-12-09')).toBeNull()
    expect(nombreFestivo('texto')).toBeNull()
  })

  it('domingo y festivo pagan 7 horas; de lunes a sábado, 10', () => {
    expect(esDomingoOFestivo('2026-12-20')).toBeTrue()
    expect(horasPagarPorFecha('2026-12-20')).toBe(7)
    expect(horasPagarPorFecha('2026-12-08')).toBe(7)
    expect(horasPagarPorFecha('2026-12-21')).toBe(10)
  })

  it('en un festivo entre semana el turno se recorta a 9:00–17:00', () => {
    expect(turnoEnFecha('2026-12-08', '08:00:00', '19:00:00')).toEqual({ inicio: '09:00', fin: '17:00', ajustado: true })
    expect(turnoEnFecha('2026-12-09', '08:00:00', '19:00:00')).toEqual({ inicio: '08:00', fin: '19:00', ajustado: false })
    expect(turnoEnFecha('2026-12-08', '17:00', '19:00')).toEqual({ inicio: '17:00', fin: '19:00', ajustado: false })
  })

  it('pago del día: completo con la jornada entera, proporcional a las horas si no', () => {
    expect(calcularPagoDia(70000, '2026-12-21')).toBe(70000)
    expect(calcularPagoDia(70000, '2026-12-21', 5)).toBe(35000)
    expect(calcularPagoDia(70000, '2026-12-08', 3.5)).toBe(35000)
    expect(calcularPagoDia(70000, '2026-12-21', 12)).toBe(70000)
  })

  it('día de la semana como lo guarda el horario, sin tildes', () => {
    expect(diaSemana('2026-12-17')).toBe('jueves')
    expect(diaSemana('2026-12-19')).toBe('sabado')
    expect(diaSemana('2026-12-16')).toBe('miercoles')
  })
})

describe('Periodos de Reportes y Contabilidad', () => {
  const HOY = '2026-12-17'

  it('la semana va de lunes a domingo y se recorta a hoy', () => {
    const p = calcularPeriodo('semana', HOY, HOY)
    expect([p.desde, p.hasta, p.enCurso]).toEqual(['2026-12-14', '2026-12-17', true])
  })

  it('el mes en curso se compara con los mismos días del mes anterior', () => {
    const p = calcularPeriodo('mes', HOY, HOY)
    expect([p.desde, p.hasta]).toEqual(['2026-12-01', '2026-12-17'])
    expect(periodoAnterior(p)).toEqual(jasmine.objectContaining({ desde: '2026-11-01', hasta: '2026-11-17' }))
  })

  it('marzo completo se compara con febrero completo', () => {
    const p = calcularPeriodo('mes', '2027-03-31', '2027-04-02')
    expect(periodoAnterior(p)).toEqual(jasmine.objectContaining({ desde: '2027-02-01', hasta: '2027-02-28' }))
  })

  it('el 29 de febrero de 2028 se compara hasta el 28 de febrero de 2027', () => {
    const p = calcularPeriodo('año', '2028-02-29', '2028-02-29')
    expect(periodoAnterior(p)).toEqual(jasmine.objectContaining({ desde: '2027-01-01', hasta: '2027-02-28' }))
  })

  it('un rango al revés se ordena y se compara con los mismos días de antes', () => {
    const p = leerPeriodo({ periodo: 'rango', desde: '2026-12-10', hasta: '2026-12-01' }, HOY)
    expect([p.desde, p.hasta]).toEqual(['2026-12-01', '2026-12-10'])
    expect(periodoAnterior(p)).toEqual(jasmine.objectContaining({ desde: '2026-11-21', hasta: '2026-11-30' }))
  })

  it('una fecha futura en la dirección se cambia por hoy', () => {
    expect(leerPeriodo({ periodo: 'dia', fecha: '2027-01-05' }, HOY).fecha).toBe(HOY)
  })

  it('cuenta días incluyendo los dos extremos y se mueve con las flechas', () => {
    expect(diasEntre('2026-12-01', '2026-12-17')).toBe(17)
    expect(moverFecha(calcularPeriodo('mes', '2026-01-15', HOY), -1)).toBe('2025-12-01')
    expect(moverFecha(calcularPeriodo('semana', HOY, HOY), 1)).toBe('2026-12-21')
  })

  it('variación porcentual; sin base no se compara', () => {
    expect(variacion(150, 100)).toBe(50)
    expect(variacion(50, -100)).toBe(150)
    expect(variacion(10, 0)).toBeNull()
  })
})

describe('Cartera por edades', () => {
  const HOY = '2026-12-17'

  it('días de mora y tramo', () => {
    expect(diasVencido('2026-12-17', HOY)).toBe(0)
    expect(diasVencido('2026-12-01', HOY)).toBe(16)
    expect(tramoDe('2026-12-01', HOY)).toBe('d1_30')
    expect(tramoDe('2026-09-01', HOY)).toBe('mas_90')
    expect(tramoDe(null, HOY)).toBe('por_vencer')
  })

  it('agrupa por cliente, suma por tramo y pone primero lo más vencido', () => {
    const r = armarCartera([
      { id: '1', tercero: 'Ana', terceroId: 'a', referencia: 'v1', fecha: null, vencimiento: '2026-12-01', saldo: 50000 },
      { id: '2', tercero: 'Ana', terceroId: 'a', referencia: 'v2', fecha: null, vencimiento: '2026-12-30', saldo: 20000 },
      { id: '3', tercero: 'Beto', terceroId: 'b', referencia: 'v3', fecha: null, vencimiento: '2026-09-01', saldo: 10000 },
      { id: '4', tercero: 'Beto', terceroId: 'b', referencia: 'v4', fecha: null, vencimiento: '2026-09-01', saldo: 0 },
    ], HOY)
    expect(r.filas.map(f => [f.tercero, f.total])).toEqual([['Beto', 10000], ['Ana', 70000]])
    expect(r.totales).toEqual({ por_vencer: 20000, d1_30: 50000, d31_60: 0, d61_90: 0, mas_90: 10000 })
    expect(r.total).toBe(80000)
  })
})

describe('Bonos por topes de venta', () => {
  const bonos = leerBonos({
    equipo: [{ tope: 2000000, bono: 20000 }, { tope: 1000000, bono: 10000 }],
    individual: [{ tope: 500000, bono: 5000 }, { tope: 0, bono: 1 }],
  })

  it('lee lo guardado: ordena, quita lo vacío y deja máximo 3', () => {
    expect(bonos.equipo.map(t => t.tope)).toEqual([1000000, 2000000])
    expect(bonos.individual).toEqual([{ tope: 500000, bono: 5000 }])
    expect(leerBonos(null)).toEqual({ equipo: [], individual: [] })
  })

  it('el tope más alto alcanzado', () => {
    expect(topeAlcanzado(1500000, bonos.equipo)).toEqual({ tope: 1000000, bono: 10000, nivel: 1 })
    expect(topeAlcanzado(999999, bonos.equipo)).toBeNull()
  })

  it('bono para todos según las ventas del día', () => {
    expect(bonoEquipoDelDia(2500000, bonos)?.monto).toBe(20000)
    expect(bonoEquipoDelDia(100, bonos)).toBeNull()
  })

  it('bono individual por cada venta que llega al tope', () => {
    expect(bonosIndividualesDelDia([600000, 100000, 500000], bonos)).toEqual([
      jasmine.objectContaining({ clave: 'individual-1', monto: 10000, concepto: '2 ventas de $500.000 o más (tope 1)' }),
    ])
  })

  it('cada tope debe ser mayor que el anterior y tener bono', () => {
    expect(validarTopes([{ tope: 1000, bono: 10 }, { tope: 1000, bono: 20 }], 'Equipo')).toContain('mayor que el anterior')
    expect(validarTopes([{ tope: 1000, bono: 0 }], 'Equipo')).toContain('falta el valor del bono')
    expect(validarTopes([{ tope: 1000, bono: 10 }, { tope: 0, bono: 0 }], 'Equipo')).toBeNull()
  })
})
