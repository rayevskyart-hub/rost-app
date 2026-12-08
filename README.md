# Рост в кайф - мини-приложение

Telegram Mini App для бота @uvatenko_bot (Егор Уватенко).

- Открыть в Telegram: https://t.me/uvatenko_bot/app
- Хостинг: GitHub Pages, https://rayevskyart-hub.github.io/rost-app/

Рабочая версия: результаты человека приходят из таблицы «Рост в кайф: события бота» (Apps Script) после проверки подписи Telegram, кнопки ведут в бота по ссылкам `t.me/uvatenko_bot?start=app...`.
Демо-режим для проверки вёрстки: `?demo=1&state=new|test|full`.

Файлы:
- `index.html` - каркас
- `styles.css` - оформление (Raleway, цвета Webolution, светлая и тёмная тема)
- `data.js` - тексты: тесты, зоны, главное узкое место, диагностика, о Егоре; адрес Apps Script и start-коды
- `app.js` - логика экранов и работа с Telegram WebApp API
- `fonts/`, `img/` - шрифты и фото
