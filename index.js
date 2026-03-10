// ticket-tag-welcome-bot.js
const {
  Client,
  GatewayIntentBits,
  EmbedBuilder,
  Partials,
  ButtonBuilder,
  ButtonStyle,
  ActionRowBuilder,
  Events,
  ActivityType
} = require('discord.js');

// ============= CONFIG =============
const BOT_TOKEN          = 'MTQ3NzgxMDMwOTYyMzE4OTcyNg.GFqg4c.vanYTDkK-_-IiNwdY0ZWbUzCNxASw_FkbvzfhY'; // ← CHANGE THIS ( Bot token )

const YOUR_GUILD_ID      = '1480929900926861476';   // ← YOUR SERVER ID (right-click server → Copy Server ID)

const WELCOME_CHANNEL_ID = '1480933856004542494';  // ← Welcome messages channel

const TICKET_CHANNEL_ID  = '1480942917303406603';     // ← Channel with the "Create Ticket" button
const STAFF_ROLE_ID      = '1480931371370287164';     // ← Staff role that sees tickets
const TICKET_CATEGORY_ID = null;                   // ← Optional: category ID for tickets, or null

const TAG_CHANNEL_ID     = '1480942880599314503';     // ← Channel to announce users with your Server Tag

// Optional fallback: custom status keyword if primaryGuild detection fails/misses
const CUSTOM_STATUS_KEYWORD = '/beef';            // e.g. users type this in custom status

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildPresences,          // Needed for presence + tag detection
    GatewayIntentBits.GuildMessageReactions
  ],
  partials: [
    Partials.Message,
    Partials.Channel,
    Partials.User
  ]
});

// Prevent duplicate tag announcements
const announcedTagUsers = new Set();

client.once(Events.ClientReady, async () => {
  console.log(`Logged in as ${client.user.tag} | ${client.user.id}`);
  console.log('Bot ready → Welcome + Tickets + Server Tag detection');

  client.user.setActivity({
    name: 'Join → discord.gg/beef | Need help? → Create Ticket',
    type: ActivityType.Streaming,
    url: 'https://www.twitch.tv/discord'
  });

  // Post persistent ticket panel (run once, or delete old message manually)
  await postTicketPanel().catch(console.error);
});

async function postTicketPanel() {
  const channel = client.channels.cache.get(TICKET_CHANNEL_ID);
  if (!channel) {
    console.warn(`Ticket panel channel ${TICKET_CHANNEL_ID} not found.`);
    return;
  }

  const embed = new EmbedBuilder()
    .setColor(0x5865F2)
    .setTitle('Support Tickets')
    .setDescription('Click below to open a private ticket.\nQuestions, reports, bugs, appeals — we’re here to help.')
    .addFields({ name: 'Staff Response Time', value: 'Usually within a few hours', inline: false })
    .setFooter({ text: 'Do NOT abuse tickets — thank you!' });

  const button = new ButtonBuilder()
    .setCustomId('create_ticket')
    .setLabel('Create Ticket')
    .setStyle(ButtonStyle.Primary)
    .setEmoji('🎫');

  const row = new ActionRowBuilder().addComponents(button);

  await channel.send({ embeds: [embed], components: [row] });
}

// ──── WELCOME EMBED ────────────────────────────────────────────
client.on(Events.GuildMemberAdd, async (member) => {
  if (member.guild.id !== YOUR_GUILD_ID) return;

  const channel = member.guild.channels.cache.get(WELCOME_CHANNEL_ID);
  if (!channel) return console.warn(`Welcome channel not found: ${WELCOME_CHANNEL_ID}`);

  const embed = new EmbedBuilder()
    .setColor(0x5865F2)
    .setTitle(`Welcome, ${member.user.username}!`)
    .setDescription(`${member.toString()}, we're glad you're here!`)
    .addFields(
      { name: 'Member Count', value: `**${member.guild.memberCount}** members now`, inline: false },
      { name: 'Get Started', value: '→ Read the rules\n→ Use </rep:> if available\n→ Need help? Click **Create Ticket** in <#' + TICKET_CHANNEL_ID + '>', inline: false }
    )
    .setThumbnail(member.user.displayAvatarURL({ size: 512 }))
    .setFooter({ text: 'Enjoy your stay!' })
    .setTimestamp();

  await channel.send({ embeds: [embed] }).catch(console.error);
});

// ──── TICKET BUTTON HANDLER ────────────────────────────────────
client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isButton()) return;
  if (interaction.customId !== 'create_ticket') return;

  await interaction.deferReply({ ephemeral: true });

  const guild = interaction.guild;
  const user = interaction.user;

  let ticketChannel;
  try {
    ticketChannel = await guild.channels.create({
      name: `ticket-${user.username}`.toLowerCase(),
      type: 0, // text
      parent: TICKET_CATEGORY_ID || undefined,
      permissionOverwrites: [
        { id: guild.id, deny: ['ViewChannel'] },
        { id: user.id, allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory'] },
        { id: STAFF_ROLE_ID, allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory'] }
      ]
    });
  } catch (err) {
    console.error('Ticket creation failed:', err);
    return interaction.editReply({ content: 'Could not create ticket — check bot permissions.', ephemeral: true });
  }

  const embed = new EmbedBuilder()
    .setColor(0x00FF88)
    .setTitle(`Ticket | ${user.username}`)
    .setDescription(`${user} — please describe your issue below.\nStaff will assist you shortly.`)
    .setTimestamp();

  await ticketChannel.send({ content: `<@&${STAFF_ROLE_ID}>`, embeds: [embed] });

  await interaction.editReply({ content: `Your ticket is here: ${ticketChannel}`, ephemeral: true });
});

// ──── SERVER TAG DETECTION (preferred method — real tag) ───────
client.on(Events.UserUpdate, async (oldUser, newUser) => {
  if (!newUser.partial) {
    // Fetch member in your guild
    let member;
    try {
      member = await client.guilds.cache.get(YOUR_GUILD_ID)?.members.fetch(newUser.id).catch(() => null);
    } catch {}

    if (!member) return;

    const primaryGuildId = newUser.primaryGuild?.identityGuildId || newUser.primaryGuild?.id;

    if (primaryGuildId === YOUR_GUILD_ID && !announcedTagUsers.has(newUser.id)) {
      const channel = client.channels.cache.get(TAG_CHANNEL_ID);
      if (!channel) return;

      const embed = new EmbedBuilder()
        .setColor(0xFFD700)
        .setTitle('Server Tag User Spotted!')
        .setDescription(`${member} is now rocking **our Server Tag**!`)
        .setThumbnail(newUser.displayAvatarURL({ size: 512 }))
        .addFields(
          { name: 'Joined Server', value: `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>`, inline: true },
          { name: 'Account Age', value: `<t:${Math.floor(newUser.createdTimestamp / 1000)}:R>`, inline: true }
        )
        .setFooter({ text: 'Thanks for repping us!' })
        .setTimestamp();

      await channel.send({ embeds: [embed] }).catch(console.error);
      announcedTagUsers.add(newUser.id);
    }
  }
});

// ──── FALLBACK: Custom status keyword detection ────────────────
client.on(Events.PresenceUpdate, async (oldP, newP) => {
  if (!newP?.guild || newP.guild.id !== YOUR_GUILD_ID) return;

  const member = newP.member ?? await newP.guild.members.fetch(newP.userId).catch(() => null);
  if (!member) return;

  const statusText = newP.activities.find(a => a.type === ActivityType.Custom)?.state?.trim() || '';

  if (statusText.includes(CUSTOM_STATUS_KEYWORD) && !announcedTagUsers.has(member.id)) {
    const channel = client.channels.cache.get(TAG_CHANNEL_ID);
    if (!channel) return;

    const embed = new EmbedBuilder()
      .setColor(0xFFAA00)
      .setTitle('Tag Supporter (Custom Status)')
      .setDescription(`${member} has **${CUSTOM_STATUS_KEYWORD}** in status — thanks for supporting!`)
      .setThumbnail(member.user.displayAvatarURL({ size: 512 }))
      .setTimestamp();

    await channel.send({ embeds: [embed] }).catch(console.error);
    announcedTagUsers.add(member.id);
  }
});

// Login
client.login(BOT_TOKEN).catch(err => {
  console.error('Login failed:', err);
  process.exit(1);
});