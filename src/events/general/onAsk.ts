import { EmbedBuilder, Events, Message } from 'discord.js';
import { channels, aiAnswerEnabled } from '../../config.json';
import { ask } from '../../services/trackerService';

const cooldowns = new Map<string, number>();
const COOLDOWN_MS = 15_000;
const MAX_CONCURRENT = 3;
let active = 0;

const event: TrackerEvent<Events.MessageCreate> = {
	type: Events.MessageCreate,
	async execute(_, message: Message) {
		// Check if the message is from a bot or not in a guild
		if (message.author.bot || !message.guild || message.channel.id != channels.aiChat) return;
		if (!aiAnswerEnabled) return;

		if (message.content.length < 5 || message.content.length > 100) {
			return message.reply({
				embeds: [
					new EmbedBuilder().setColor('Red').setTitle('پیامت باید بین ۵ تا ۱۰۰ کاراکتر باشه تا بتونم کمکت کنم 😎')
				]
			});
		}

		const now = Date.now();
		for (const [id, expiry] of cooldowns) {
			if (expiry <= now) cooldowns.delete(id);
		}
		if (active >= MAX_CONCURRENT || cooldowns.has(message.author.id) || cooldowns.size >= 10000) return;
		cooldowns.set(message.author.id, now + COOLDOWN_MS);
		active++;
		let answer: string | null;
		try {
			answer = await ask(message.content);
		} finally {
			active--;
		}
		if (typeof answer === 'string') answer = answer.slice(0, 4096) || null;

		if (answer == null) {
			return message.reply({
				embeds: [
					new EmbedBuilder().setColor('Red').setTitle('متاسفانه جوابی ندارم 🥹')
				]
			});
		}

		if (answer.length <= 256) {
			await message.reply({
				embeds: [
					new EmbedBuilder().setColor('Green').setTitle(answer)
				]
			})
		} else {
			await message.reply({
				embeds: [
					new EmbedBuilder().setColor('Green').setDescription(answer)
				]
			})
		}
	},
};

export default event;
