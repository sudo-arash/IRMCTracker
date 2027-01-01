import { Message, PermissionFlagsBits } from 'discord.js';
import config from '../config.json';
import { ModerationPolicy, shouldModerate } from './security';

const policy = (config as { moderation?: ModerationPolicy }).moderation ?? {};

export async function moderateMessage(message: Message): Promise<void> {
    if (!message.guild || message.author.bot) return;
    const channel = message.channel;
    const parentChannelId = channel.isThread() ? channel.parentId : null;
    const categoryId = channel.isThread() ? channel.parent?.parentId :
        ('parentId' in channel ? channel.parentId : null);
    if (shouldModerate({
        content: message.content,
        bot: message.author.bot,
        inGuild: true,
        administrator: message.member?.permissions.has(PermissionFlagsBits.Administrator) ?? false,
        channelId: channel.id,
        parentChannelId,
        categoryId
    }, policy)) await message.delete();
}
