from fastapi import APIRouter

from app.services.ollama_service import analyze_route

router = APIRouter()


@router.get("/route")

async def route_analysis(

    source: str,

    destination: str
):

    result = analyze_route(
        source,
        destination
    )

    return result