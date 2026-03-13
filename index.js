require('dotenv').config();
const { Telegraf, Markup, Scenes, session } = require('telegraf');

// Инициализация бота
const bot = new Telegraf(process.env.BOT_TOKEN);

// Данные товаров (в реальном проекте лучше использовать базу данных)
const products = {
  pc: [
    { id: 1, name: 'Игровой ПК Intel i5', description: 'Мощный игровой компьютер с Intel i5, 16GB RAM, GTX 1660.', price: 10 000 000 },
    { id: 2, name: 'Офисный ПК AMD Ryzen 3', description: 'Компактный офисный ПК для работы.', price: 7 500 000 },
    { id: 7, name: 'Геймерский ПК Intel i7', description: 'Высокопроизводительный ПК для игр и работы.', price: 18 000 000 }
  ],
  monitors: [
    { id: 3, name: 'Монитор 24" Full HD', description: 'Качественный монитор с разрешением 1920x1080.', price: 1 700 000 },
    { id: 8, name: 'Монитор 27" 4K', description: 'Высококачественный 4K монитор.', price: 3 200 000 }
  ],
  keyboards: [
    { id: 4, name: 'Механическая клавиатура', description: 'RGB подсветка, механические переключатели.', price: 1 500 000 },
    { id: 9, name: 'Беспроводная клавиатура', description: 'Компактная беспроводная клавиатура.', price: 1 000 000 }
  ],
  mice: [
    { id: 5, name: 'Игровая мышь', description: 'Высокоточная оптическая мышь с 1000 DPI.', price:  1 100 000 },
    { id: 10, name: 'Беспроводная мышь', description: 'Эргономичная беспроводная мышь.', price: 850 000}
  ],
  headphones: [
    { id: 6, name: 'Наушники с микрофоном', description: 'Беспроводные наушники с активным шумоподавлением.', price: 1 600 000 },
    { id: 11, name: 'Игровые наушники', description: 'Наушники с 7.1 surround sound.', price: 2 300 000 }
  ]
};

// Корзины пользователей (в памяти, в реальном проекте - база данных)
const carts = {};

// Заказы
const orders = [];

// Сцена оформления заказа
const orderWizard = new Scenes.WizardScene(
  'order-wizard',
  (ctx) => {
    if (!ctx.message || !ctx.message.text) return;
    ctx.reply('Введите ваше имя:');
    return ctx.wizard.next();
  },
  (ctx) => {
    if (!ctx.message || !ctx.message.text) return;
    ctx.wizard.state.name = ctx.message.text;
    ctx.reply('Введите ваш номер телефона:');
    return ctx.wizard.next();
  },
  (ctx) => {
    if (!ctx.message || !ctx.message.text) return;
    ctx.wizard.state.phone = ctx.message.text;
    ctx.reply('Введите адрес доставки:');
    return ctx.wizard.next();
  },
  async (ctx) => {
    if (!ctx.message || !ctx.message.text) return;
    ctx.wizard.state.address = ctx.message.text;
    // Создать заказ
    const userId = ctx.from.id;
    const cart = carts[userId] || [];
    if (cart.length === 0) {
      ctx.reply('Ваша корзина пуста!', Markup.keyboard([['Назад']]).resize());
      return ctx.scene.leave();
    }
    const order = {
      id: orders.length + 1,
      userId,
      name: ctx.wizard.state.name,
      phone: ctx.wizard.state.phone,
      address: ctx.wizard.state.address,
      items: [...cart],
      total: cart.reduce((sum, item) => sum + item.price, 0),
      date: new Date()
    };
    orders.push(order);
    carts[userId] = []; // Очистить корзину

    // Отправить админу
    const adminMessage = `Новый заказ #${order.id}\nИмя: ${order.name}\nТелефон: ${order.phone}\nАдрес: ${order.address}\nТовары:\n${order.items.map(item => `- ${item.name} (${item.price} сум)`).join('\n')}\nИтого: ${order.total} сум`;
    try {
      await bot.telegram.sendMessage(process.env.ADMIN_CHAT_ID, adminMessage);
    } catch (error) {
      console.error('Ошибка отправки сообщения админу:', error);
    }

    ctx.reply('Заказ оформлен! Администратор свяжется с вами скоро.', Markup.keyboard([['Назад']]).resize());
    return ctx.scene.leave();
  }
);

const stage = new Scenes.Stage([orderWizard]);
bot.use(session());
bot.use(stage.middleware());

// Обработка не-текстовых сообщений
bot.on('message', (ctx, next) => {
  console.log('Chat ID:', ctx.chat.id); // Временный лог для получения ID группы
  if (!ctx.message.text) {
    return ctx.reply('Пожалуйста, отправляйте текстовые сообщения.', mainMenu);
  }
  return next();
});

// Категории
const categories = {
  pc: '💻 ПК',
  monitors: '🖥 Мониторы',
  keyboards: '⌨ Клавиатуры',
  mice: '🖱 Мышки',
  headphones: '🎧 Наушники'
};

// Главное меню
const mainMenu = Markup.keyboard([
  ['🛒 Каталог'],
  ['🛍 Корзина'],
  ['📦 Мои заказы'],
  ['📞 Контакты']
]).resize();

// Старт
bot.start((ctx) => {
  ctx.reply('Добро пожаловать в PC Store!', mainMenu);
});

// Главное меню
bot.hears('🛒 Каталог', (ctx) => {
  ctx.session.state = 'categories';
  const keyboard = Object.keys(categories).map(key => [categories[key]]);
  keyboard.push(['Назад']);
  ctx.reply('Выберите категорию:', Markup.keyboard(keyboard).resize());
});

bot.hears('🛍 Корзина', (ctx) => {
  const userId = ctx.from.id;
  const cart = carts[userId] || [];
  if (cart.length === 0) {
    ctx.reply('Ваша корзина пуста.', Markup.keyboard([['Назад']]).resize());
  } else {
    let message = 'Ваша корзина:\n';
    cart.forEach((item, index) => {
      message += `${index + 1}. ${item.name} - ${item.price} сум\n`;
    });
    message += `\nИтого: ${cart.reduce((sum, item) => sum + item.price, 0)} сум`;
    const keyboard = cart.map((item, index) => [`Удалить ${index + 1}`]);
    keyboard.push(['Оформить заказ']);
    ctx.reply(message, Markup.keyboard([...keyboard, ['Назад']]).resize());
  }
});

bot.hears('📦 Мои заказы', (ctx) => {
  const userId = ctx.from.id;
  const userOrders = orders.filter(order => order.userId === userId);
  if (userOrders.length === 0) {
    ctx.reply('У вас нет заказов.', Markup.keyboard([['Назад']]).resize());
  } else {
    let message = 'Ваши заказы:\n';
    userOrders.forEach(order => {
      message += `Заказ #${order.id} - ${order.total} сум - ${order.date.toLocaleDateString()}\n`;
    });
    ctx.reply(message, Markup.keyboard([['Назад']]).resize());
  }
});

bot.hears('📞 Контакты', (ctx) => {
  ctx.reply('Контакты: +998 77 310 44 15', Markup.keyboard([['Назад']]).resize());
});

// Категории
Object.keys(categories).forEach(cat => {
  bot.hears(categories[cat], (ctx) => {
    ctx.session.state = 'products';
    const catProducts = products[cat];
    if (catProducts.length === 0) {
      ctx.reply('Товары в этой категории отсутствуют.', Markup.keyboard([['Назад']]).resize());
    } else {
      const keyboard = catProducts.map(product => [product.name]);
      keyboard.push(['Назад']);
      ctx.reply('Выберите товар:', Markup.keyboard(keyboard).resize());
    }
  });
});

// Просмотр товара
Object.values(products).flat().forEach(product => {
  bot.hears(product.name, (ctx) => {
    ctx.reply(`${product.name}\n${product.description}\nЦена: ${product.price} сум`, Markup.inlineKeyboard([
      Markup.button.callback('Добавить в корзину', `add_${product.id}`)
    ]));
  });
});

// Добавление в корзину
bot.action(/add_(\d+)/, (ctx) => {
  const productId = parseInt(ctx.match[1]);
  const product = Object.values(products).flat().find(p => p.id === productId);
  if (product) {
    const userId = ctx.from.id;
    if (!carts[userId]) carts[userId] = [];
    carts[userId].push(product);
    ctx.answerCbQuery('Товар добавлен в корзину!');
    ctx.reply('Товар добавлен в корзину!', mainMenu);
  }
});

// Удаление из корзины
bot.hears(/Удалить (\d+)/, (ctx) => {
  const index = parseInt(ctx.match[1]) - 1;
  const userId = ctx.from.id;
  const cart = carts[userId] || [];
  if (index >= 0 && index < cart.length) {
    cart.splice(index, 1);
    ctx.reply('Товар удален из корзины.', mainMenu);
  } else {
    ctx.reply('Неверный индекс.', mainMenu);
  }
});

bot.hears('Оформить заказ', (ctx) => {
  ctx.scene.enter('order-wizard');
});

bot.hears('Назад', (ctx) => {
  ctx.reply('Главное меню', mainMenu);
});

// Админ-панель
bot.command('admin', (ctx) => {
  if (ctx.from.id.toString() === process.env.ADMIN_CHAT_ID) {
    if (orders.length === 0) {
      ctx.reply('Нет заказов.', Markup.keyboard([['Назад']]).resize());
    } else {
      let message = 'Все заказы:\n';
      orders.forEach(order => {
        message += `Заказ #${order.id} - Пользователь: ${order.name} (${order.phone}) - Итого: ${order.total} сум\n`;
      });
      ctx.reply(message, Markup.keyboard([['Назад']]).resize());
    }
  } else {
    ctx.reply('Доступ запрещен.', Markup.keyboard([['Назад']]).resize());
  }
});

bot.command('getid', (ctx) => {
  ctx.reply(`ID этого чата: ${ctx.chat.id}`);
});

// Запуск бота
bot.launch();
console.log('Бот запущен!');

// Graceful shutdown
process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
