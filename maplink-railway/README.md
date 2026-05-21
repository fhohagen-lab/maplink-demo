# Maplink Location Reasoning — Demo

Demo interativa que mostra o conceito de Location Reasoning usando as APIs reais da Maplink.

## Como funciona

1. Usuário digita uma pergunta em português natural
2. Claude interpreta a intenção (origem, destino, veículo)
3. Geocode API converte endereços em coordenadas
4. Trip API calcula distância e tempo
5. Toll API calcula pedágios
6. Claude narra o resultado com os dados reais

## Deploy no Railway

Basta conectar este repositório no Railway. O servidor sobe automaticamente na porta definida pela variável PORT.
