import { z } from 'zod';
import { AiAdvisorUnavailableError, type AdvisorInput, type AiAdvisor, type Recommendation } from './ai-advisor.js';

const recommendationsSchema = z.object({
  recommendations: z
    .array(
      z.object({
        dayIndex: z.number().int().nonnegative(),
        dishId: z.number().int().positive().nullable(),
        text: z.string().trim().min(1).max(1000),
      }),
    )
    .min(3)
    .max(10),
});

// GoF Adapter: the application port stays independent of Ollama's HTTP protocol.
export class OllamaAdvisor implements AiAdvisor {
  constructor(
    private readonly baseUrl: string,
    private readonly model: string,
  ) {
    const url = new URL(baseUrl);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Invalid Ollama URL');
    if (!model.trim()) throw new Error('OLLAMA_MODEL is required');
  }

  async recommend(input: AdvisorInput): Promise<Recommendation[]> {
    try {
      const response = await fetch(`${this.baseUrl.replace(/\/$/, '')}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(60000),
        redirect: 'error',
        body: JSON.stringify({
          model: this.model,
          stream: false,
          format: 'json',
          options: { temperature: 0.2, num_predict: 1500 },
          messages: [
            {
              role: 'system',
              content:
                'Ты анализируешь готовые показатели питания. Ответь по-русски JSON-объектом {"recommendations":[{"dayIndex":0,"dishId":null,"text":"..."}]}. Дай от 3 до 10 кратких рекомендаций. Используй только переданные дни и dishId. Не пересчитывай числа, не давай медицинских советов, не называй новые продукты или блюда. При неполных данных о БЖУ сообщи об этом. Изменения пользователь делает сам.',
            },
            { role: 'user', content: JSON.stringify(input) },
          ],
        }),
      });
      if (!response.ok) throw new Error('Provider failed');
      const envelope = z.object({ message: z.object({ content: z.string().max(20000) }) }).parse(await response.json());
      const { recommendations } = recommendationsSchema.parse(JSON.parse(envelope.message.content));
      const days = new Set(input.days.map((day) => day.dayIndex));
      const dishes = new Set(input.catalogDishIds);
      if (recommendations.some((r) => !days.has(r.dayIndex) || (r.dishId !== null && !dishes.has(r.dishId)))) {
        throw new Error('Provider returned an unknown reference');
      }
      return recommendations;
    } catch {
      throw new AiAdvisorUnavailableError('Сервис анализа не вернул корректный ответ');
    }
  }
}
