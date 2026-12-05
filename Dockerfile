FROM python:3.13-slim
WORKDIR /app
COPY src/ src/
COPY tools/build.py tools/serve.py tools/
RUN python3 tools/build.py
EXPOSE 3000
CMD ["python3", "tools/serve.py"]
