import os
import asyncio
from dotenv import load_dotenv
from aiogram import Bot, Dispatcher, F
from aiogram.types import Message, InlineKeyboardButton, WebAppInfo, FSInputFile
from aiogram.utils.keyboard import InlineKeyboardBuilder

load_dotenv()
BOT_TOKEN = os.getenv("BOT_TOKEN")
WEBAPP_URL = os.getenv("WEBAPP_URL", "https://your-miniapp.example.com")

bot = Bot(token=BOT_TOKEN)
dp = Dispatcher()

WELCOME_IMG = "welcome_letcoin.jpg"  # optionally ship a local image to send on /start

@dp.message(F.text == "/start")
async def start(msg: Message):
    kb = InlineKeyboardBuilder()
    kb.add(
        InlineKeyboardButton(
            text="🎮 ابدأ — افتح Letcoin",
            web_app=WebAppInfo(url=WEBAPP_URL + "?startapp=" + (msg.from_user.username or str(msg.from_user.id)))
        )
    )
    if os.path.exists(WELCOME_IMG):
        await msg.answer_photo(
            photo=FSInputFile(WELCOME_IMG),
            caption="أهلاً بك في Letcoin 💎 افتح اللعبة وابدأ بجمع العملات وتطوير صورك!",
            reply_markup=kb.as_markup()
        )
    else:
        await msg.answer(
            "أهلاً بك في Letcoin 💎 افتح اللعبة وابدأ بجمع العملات وتطوير صورك!",
            reply_markup=kb.as_markup()
        )

async def main():
    await dp.start_polling(bot)

if __name__ == "__main__":
    asyncio.run(main())
