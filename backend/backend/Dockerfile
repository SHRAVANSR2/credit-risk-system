FROM python:3.11-slim

WORKDIR /app

# System deps for LightGBM and mysqlclient
RUN apt-get update && apt-get install -y \
    build-essential \
    libgomp1 \
    default-libmysqlclient-dev \
    pkg-config \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8000

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--reload"]
