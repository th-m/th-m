idf_component_register(SRCS "main.cpp" "wake_chime.c" "../../scene.cpp" INCLUDE_DIRS "../.." EMBED_FILES "earth.tiles" "earth.pal" "deer.rgba" "sleigh.rgba")
target_compile_options(${COMPONENT_LIB} PRIVATE -O3 -ffast-math)
target_compile_definitions(${COMPONENT_LIB} PRIVATE ORBIT_TIMING)
