FROM python:3.12-slim
WORKDIR /workspace/backend
COPY backend/requirements.txt /tmp/requirements.txt
# CPU image for cloud inference; use a separate GPU environment for offline indexing.
RUN pip install --no-cache-dir 'torch>=2.6,<3' --index-url https://download.pytorch.org/whl/cpu \
    && pip install --no-cache-dir -r /tmp/requirements.txt
COPY backend /workspace/backend
EXPOSE 8000 8001
CMD ["python", "-m", "uvicorn", "entrypoints.websocket_api:app", "--host", "0.0.0.0", "--port", "8000"]
