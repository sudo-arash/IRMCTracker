import { EmbedBuilder, Events, Message } from 'discord.js';
import { channels, aiAnswerEnabled } from '../../config.json';
import { ask } from '../../services/trackerService';

import { RequestGate } from '../../services/security';
const gate = new RequestGate();

const event: TrackerEvent<Events.MessageCreate> = {
	type: Events.MessageCreate,
	async execute(_, message: Message) {
		// Check if the message is from a bot or not in a guild
		if (message.author.bot || !message.guild || message.channel.id != channels.aiChat) return;
		if (!aiAnswerEnabled) return;

		if (message.content.length < 5 || message.content.length > 100) {
			await message.reply({
				embeds: [
					new EmbedBuilder().setColor('Red').setTitle('پیامت باید بین ۵ تا ۱۰۰ کاراکتر باشه تا بتونم کمکت کنم 😎')
				]
			});
			return;
		}

		const release = gate.acquire(message.author.id);
		if (!release) return;
		let answer: string | null;
		try {
			answer = await ask(message.content);
		} finally {
			release();
		}
		if (typeof answer === 'string') answer = answer.slice(0, 4096) || null;

		if (answer == null) {
			await message.reply({
				embeds: [
					new EmbedBuilder().setColor('Red').setTitle('متاسفانه جوابی ندارم 🥹')
				]
			});
			return;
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
