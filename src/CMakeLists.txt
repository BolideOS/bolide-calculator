add_library(bolide-calculator main.cpp resources.qrc)
set_target_properties(bolide-calculator PROPERTIES PREFIX "")

target_link_libraries(bolide-calculator PUBLIC
	AsteroidApp)

install(TARGETS bolide-calculator
	DESTINATION ${CMAKE_INSTALL_LIBDIR})
