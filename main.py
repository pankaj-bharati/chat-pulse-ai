from fastapi import FastAPI
from pydantic import BaseModel
import os
from openai import OpenAI
from fastapi.responses import StreamingResponse
from dotenv import load_dotenv
from fastapi.middleware.cors import CORSMiddleware

load_dotenv()

client = OpenAI(
    api_key=os.getenv("LLAMA_API_KEY"), base_url="https://api.groq.com/openai/v1"
)


class Greeting(BaseModel):
    name: str
    mood: str = "happy"


class PromptRequest(BaseModel):
    prompt: str


class PromptResponse(BaseModel):
    response: str

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],  # your frontend
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def home():
    return {"message": "API is working 🚀"}


@app.get("/hello")
def say_hello(name: str = "Pankaj"):
    return {"message": f"Hello {name}"}


@app.get("/greet")
def greet(name: str, mood: str = "happy"):
    return {"message": f"Hey {name}, you seem {mood} today!"}


@app.post("/greet")
def greet(greeting: Greeting):
    return {"message": f"Hey {greeting.name}, you seem {greeting.mood} today!"}


@app.put("/greet")
def greet(greeting: Greeting):
    return {"message": f"Hey {greeting.name}, you seem {greeting.mood} today!"}


@app.post("/ask-ai")
def ask_ai(data: PromptRequest):
    response = client.chat.completions.create(
        model="llama-3.3-70b-versatile",  # fast + cheap
        messages=[{"role": "user", "content": data.prompt}],
        temperature=0.7,
    )

    return {"response": response.choices[0].message.content}


@app.post("/ask-ai-stream")
def ask_ai_stream(data: PromptRequest):

    def generate():
        stream = client.chat.completions.create(
            model="llama-3.3-70b-versatile",  # or your model
            messages=[{"role": "user", "content": data.prompt}],
            stream=True,
        )

        for chunk in stream:
            content = chunk.choices[0].delta.content
            if content:
                yield content

    return StreamingResponse(generate(), media_type="text/plain")
