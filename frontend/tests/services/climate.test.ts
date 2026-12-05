import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getEventWeather } from '@/services/climate'

const date = '2040-03-10'
const location = { latitude: -23.55, longitude: -46.63, city: 'São Paulo' }

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function forecast(code: number, isDay = 1, forecastDate = date, forecastTime = '20:00', timezone?: string) {
  return {
    ...(timezone ? { timezone } : {}),
    hourly: {
      time: [`${forecastDate}T${forecastTime}`],
      temperature_2m: [22],
      relative_humidity_2m: [58],
      apparent_temperature: [20],
      precipitation_probability: [30],
      weather_code: [code],
      wind_speed_10m: [12],
      is_day: [isDay],
    },
    daily: {
      time: [forecastDate],
      weather_code: [code],
      temperature_2m_max: [26],
      temperature_2m_min: [17],
      precipitation_probability_max: [40],
    },
  }
}

function mockFetch(...responses: Response[]) {
  const fetchMock = vi.fn()
  for (const response of responses) fetchMock.mockResolvedValueOnce(response)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2040-03-07T12:00:00'))
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('getEventWeather', () => {
  it.each([
    [0, 1, 'Céu limpo', 'clear-day', 'clear'],
    [0, 0, 'Céu limpo', 'clear-night', 'clear'],
    [1, 1, 'Parcialmente nublado', 'partly-cloudy-day', 'partly-cloudy'],
    [3, 1, 'Nublado', 'overcast', 'cloudy'],
    [45, 1, 'Neblina', 'fog-day', 'fog'],
    [53, 1, 'Garoa', 'drizzle', 'rain'],
    [63, 1, 'Chuva', 'rain', 'rain'],
    [80, 1, 'Pancadas de chuva', 'partly-cloudy-day-rain', 'rain'],
    [71, 1, 'Neve', 'snow', 'snow'],
    [86, 1, 'Pancadas de neve', 'snow', 'snow'],
    [95, 1, 'Tempestade', 'thunderstorms-day-rain', 'storm'],
    [999, 1, 'Condição não identificada', 'not-available', 'cloudy'],
  ] as const)(
    'mapeia a condição %s para a apresentação correta',
    async (code, isDay, condition, iconSlug, theme) => {
      mockFetch(jsonResponse(forecast(code, isDay)))

      const weather = await getEventWeather(location, date, '20:00', new AbortController().signal)

      expect(weather).toMatchObject({
        condition,
        iconSlug,
        theme,
        temperature: '22°C',
        forecastType: 'hourly',
      })
    },
  )

  it('usa o resumo diário quando o evento não tem horário', async () => {
    mockFetch(jsonResponse(forecast(3)))

    const weather = await getEventWeather(location, date, null, new AbortController().signal)

    expect(weather).toMatchObject({
      condition: 'Nublado',
      temperature: '17°–26°C',
      precipitation: '40%',
      forecastType: 'daily',
    })
    expect(weather).not.toHaveProperty('humidity')
  })

  it('usa a busca de localidades quando o evento não tem coordenadas', async () => {
    const fetchMock = mockFetch(
      jsonResponse({ resultados: [{ latitude: -23.55, longitude: -46.63, country_code: 'BR' }] }),
      jsonResponse(forecast(0)),
    )

    await getEventWeather(
      { latitude: null, longitude: null, city: 'São Paulo' },
      date,
      '20:00',
      new AbortController().signal,
    )

    expect(String(fetchMock.mock.calls[0][0])).toContain(
      '/api/clima/localidades/?nome=S%C3%A3o+Paulo&pais=BR',
    )
    expect(String(fetchMock.mock.calls[1][0])).toContain(
      '/api/clima/previsao/?latitude=-23.55&longitude=-46.63&dias=16',
    )
  })

  it('solicita sempre os 16 dias para aproveitar o cache compartilhado', async () => {
    const otherDate = '2040-03-12'
    const fetchMock = mockFetch(jsonResponse(forecast(0)), jsonResponse(forecast(0, 1, otherDate)))

    await getEventWeather(location, date, '20:00', new AbortController().signal)
    await getEventWeather(location, otherDate, '20:00', new AbortController().signal)

    const requestUrls = fetchMock.mock.calls.map(([url]) => new URL(String(url), 'http://localhost'))
    expect(requestUrls.map((url) => url.searchParams.get('dias'))).toEqual(['16', '16'])
  })

  it('usa o primeiro resultado se a busca não devolver código de país', async () => {
    const fetchMock = mockFetch(
      jsonResponse({ resultados: [{ latitude: -23.55, longitude: -46.63 }] }),
      jsonResponse(forecast(0)),
    )

    await getEventWeather(
      { latitude: null, longitude: null, city: 'São Paulo' },
      date,
      '20:00',
      new AbortController().signal,
    )

    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('informa quando não há local ou cidade para consultar', async () => {
    const signal = new AbortController().signal
    await expect(getEventWeather(undefined, date, '20:00', signal)).rejects.toThrow('não tem coordenadas')
    await expect(
      getEventWeather({ latitude: null, longitude: null, city: '  ' }, date, '20:00', signal),
    ).rejects.toThrow('não tem coordenadas')
  })

  it('informa quando a geocodificação não encontra a cidade', async () => {
    mockFetch(jsonResponse({ resultados: [] }))

    await expect(
      getEventWeather(
        { latitude: null, longitude: null, city: 'Cidade inexistente' },
        date,
        '20:00',
        new AbortController().signal,
      ),
    ).rejects.toThrow('Não encontramos a cidade')
  })

  it('informa quando falta a data ou a previsão ainda não está disponível', async () => {
    const signal = new AbortController().signal
    await expect(getEventWeather(location, undefined, '20:00', signal)).rejects.toThrow('data deste evento')
    mockFetch(jsonResponse({ daily: { time: [] } }))
    await expect(getEventWeather(location, date, '20:00', signal)).rejects.toThrow(
      'O serviço oferece previsão para até 16 dias',
    )
  })

  it('não consulta o serviço para eventos encerrados', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    vi.setSystemTime(new Date('2040-03-07T12:00:00Z'))

    await expect(
      getEventWeather(location, '2040-03-06', '20:00', new AbortController().signal),
    ).rejects.toThrow('Este evento já aconteceu')
    await expect(
      getEventWeather(location, '2040-03-07', '20:00', new AbortController().signal, {
        timeZone: 'UTC',
        endDate: '2040-03-07',
        endTime: '11:00',
      }),
    ).rejects.toThrow('Este evento já aconteceu')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('mostra a previsão de hoje para um evento em andamento', async () => {
    vi.setSystemTime(new Date('2040-03-07T12:00:00Z'))
    mockFetch(jsonResponse(forecast(3, 1, '2040-03-07', '12:00')))

    const weather = await getEventWeather(location, '2040-03-06', '20:00', new AbortController().signal, {
      startsAt: '2040-03-06T20:00:00Z',
      endDate: '2040-03-10',
      endTime: '22:00',
      timeZone: 'UTC',
    })

    expect(weather).toMatchObject({ forecastType: 'hourly', eventInProgress: true })
  })

  it('converte o horário de início para o fuso da previsão antes do evento', async () => {
    vi.setSystemTime(new Date('2040-03-07T00:00:00Z'))
    const fetchMock = mockFetch(jsonResponse(forecast(0, 1, '2040-03-06', '21:00', 'America/Rio_Branco')))

    const weather = await getEventWeather(location, '2040-03-06', '23:00', new AbortController().signal, {
      startsAt: '2040-03-07T02:00:00Z',
      endDate: '2040-03-07',
      endTime: '02:00',
      endsAt: '2040-03-07T05:00:00Z',
      timeZone: 'America/Sao_Paulo',
    })

    expect(weather).toMatchObject({ forecastType: 'hourly', temperature: '22°C' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('usa a hora local do fuso devolvido pela previsão durante o evento', async () => {
    vi.setSystemTime(new Date('2040-03-07T03:30:00Z'))
    const fetchMock = mockFetch(jsonResponse(forecast(0, 1, '2040-03-06', '22:00', 'America/Rio_Branco')))

    const weather = await getEventWeather(location, '2040-03-06', '23:00', new AbortController().signal, {
      startsAt: '2040-03-07T02:00:00Z',
      endDate: '2040-03-07',
      endTime: '02:00',
      endsAt: '2040-03-07T05:00:00Z',
      timeZone: 'America/Sao_Paulo',
    })

    expect(weather.forecastType).toBe('hourly')
    expect(weather.temperature).toBe('22°C')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('usa o resumo diário se o horário não aparecer nos dados horários', async () => {
    const dados = forecast(0)
    dados.hourly.time = [`${date}T10:00`]
    mockFetch(jsonResponse(dados))

    const weather = await getEventWeather(location, date, '20:00', new AbortController().signal)

    expect(weather.forecastType).toBe('daily')
  })

  it('exibe a mensagem do backend quando ele e o Open-Meteo falham', async () => {
    mockFetch(jsonResponse({ detail: 'Serviço indisponível.' }, 502), jsonResponse({ error: true }, 429))

    await expect(getEventWeather(location, date, '20:00', new AbortController().signal)).rejects.toThrow(
      'Serviço indisponível.',
    )
  })

  it('usa uma mensagem padrão quando a resposta de erro não é JSON', async () => {
    mockFetch(new Response('indisponível', { status: 502 }), new Response('indisponível', { status: 503 }))

    await expect(getEventWeather(location, date, '20:00', new AbortController().signal)).rejects.toThrow(
      'Não foi possível consultar a previsão do tempo.',
    )
  })

  it('usa uma mensagem amigável para erros 4xx do backend', async () => {
    mockFetch(jsonResponse({ detail: 'Informe uma cidade válida.' }, 400))

    await expect(getEventWeather(location, date, '20:00', new AbortController().signal)).rejects.toThrow(
      'Não foi possível consultar a previsão do tempo.',
    )
  })

  it('não exibe os detalhes de validação devolvidos pelo backend', async () => {
    mockFetch(jsonResponse({ latitude: ['Latitude inválida.'] }, 400))

    await expect(getEventWeather(location, date, '20:00', new AbortController().signal)).rejects.toThrow(
      'Não foi possível consultar a previsão do tempo.',
    )
  })

  it('não exibe a mensagem crua de limite de requisições', async () => {
    mockFetch(jsonResponse({ detail: 'Request was throttled.' }, 429))

    await expect(getEventWeather(location, date, '20:00', new AbortController().signal)).rejects.toThrow(
      'Não foi possível consultar a previsão do tempo.',
    )
  })

  describe('quando o backend não consegue consultar o clima', () => {
    it('consulta o Open-Meteo direto do navegador com os mesmos parâmetros', async () => {
      const fetchMock = mockFetch(
        jsonResponse({ detail: 'Não foi possível consultar o serviço de clima.' }, 502),
        jsonResponse(forecast(63)),
      )

      const weather = await getEventWeather(location, date, '20:00', new AbortController().signal)

      expect(weather).toMatchObject({ condition: 'Chuva', precipitation: '30%', forecastType: 'hourly' })
      expect(fetchMock).toHaveBeenCalledTimes(2)
      const url = new URL(fetchMock.mock.calls[1][0] as string)
      expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast')
      expect(Object.fromEntries(url.searchParams)).toMatchObject({
        latitude: '-23.55',
        longitude: '-46.63',
        forecast_days: '16',
        timezone: 'auto',
      })
      expect(url.searchParams.get('hourly')).toContain('precipitation_probability')
      expect(url.searchParams.get('daily')).toContain('precipitation_probability_max')
      // Sem cookies da sessão do CultHub.
      expect(fetchMock.mock.calls[1][1]).not.toHaveProperty('credentials')
    })

    it('usa o fuso devolvido pelo Open-Meteo', async () => {
      mockFetch(jsonResponse({}, 502), jsonResponse(forecast(0, 1, date, '20:00', 'America/Sao_Paulo')))

      const weather = await getEventWeather(location, date, '20:00', new AbortController().signal)

      expect(weather.forecastTimeZone).toBe('America/Sao_Paulo')
    })

    it('mantém a mensagem do backend se o Open-Meteo devolver erro no corpo', async () => {
      mockFetch(
        jsonResponse({ detail: 'Serviço indisponível.' }, 502),
        jsonResponse({ error: true, reason: 'Daily API request limit exceeded.' }),
      )

      await expect(getEventWeather(location, date, '20:00', new AbortController().signal)).rejects.toThrow(
        'Serviço indisponível.',
      )
    })

    it('mantém a mensagem do backend se a rede falhar na consulta direta', async () => {
      const fetchMock = mockFetch(jsonResponse({ detail: 'Serviço indisponível.' }, 502))
      fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))

      await expect(getEventWeather(location, date, '20:00', new AbortController().signal)).rejects.toThrow(
        'Serviço indisponível.',
      )
    })

    it.each([400, 429])('não consulta o Open-Meteo direto quando o backend responde %s', async (status) => {
      const fetchMock = mockFetch(jsonResponse({ detail: 'erro' }, status))

      await expect(getEventWeather(location, date, '20:00', new AbortController().signal)).rejects.toThrow(
        'Não foi possível consultar a previsão do tempo.',
      )
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    it('não consulta o Open-Meteo direto se a consulta já foi cancelada', async () => {
      const controller = new AbortController()
      const fetchMock = vi.fn().mockImplementationOnce(async () => {
        controller.abort()
        return jsonResponse({}, 502)
      })
      vi.stubGlobal('fetch', fetchMock)

      await expect(getEventWeather(location, date, '20:00', controller.signal)).rejects.toThrow()
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })
  })
})
